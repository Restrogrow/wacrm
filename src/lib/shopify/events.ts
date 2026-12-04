// ============================================================
// Shopify events → WhatsApp templates — pure registry + payload
// helpers, no I/O.
//
// Each ShopifyEvent is something the merchant can attach an approved
// template to in Settings → Shopify. Template body variables ({{1}},
// {{2}}, …) are filled from SHOPIFY_VARIABLES, resolved against a
// MessageContext built from the webhook payload (plus the stored order
// for fulfillment updates, which carry no customer details).
//
// Payload shapes: Shopify webhook JSON (REST resource format) for
// orders, fulfillments, fulfillment_events and checkouts.
// ============================================================

export const SHOPIFY_EVENTS = [
  'order_placed',
  'cod_order_placed',
  'order_shipped',
  'out_for_delivery',
  'cod_out_for_delivery',
  'order_delivered',
  'feedback_request',
  'reorder_reminder',
  'order_cancelled',
  'abandoned_checkout',
] as const;

export type ShopifyEvent = (typeof SHOPIFY_EVENTS)[number];

export function isShopifyEvent(value: unknown): value is ShopifyEvent {
  return (
    typeof value === 'string' &&
    (SHOPIFY_EVENTS as readonly string[]).includes(value)
  );
}

export interface EventMeta {
  label: string;
  description: string;
  /** Marketing messages need the customer's opt-in; opted-out contacts are skipped. */
  marketing: boolean;
}

export const EVENT_META: Record<ShopifyEvent, EventMeta> = {
  order_placed: {
    label: 'Order placed',
    description: 'Order confirmation as soon as the customer checks out.',
    marketing: false,
  },
  cod_order_placed: {
    label: 'COD order placed',
    description:
      'Cash-on-delivery orders. Use a template with "Confirm" / "Cancel" quick-reply buttons; replies land in the inbox and can trigger automations. If off, COD orders use "Order placed".',
    marketing: false,
  },
  order_shipped: {
    label: 'Order shipped',
    description:
      'When a fulfillment is created, with the courier and tracking link.',
    marketing: false,
  },
  out_for_delivery: {
    label: 'Out for delivery',
    description: 'When the carrier marks the shipment out for delivery.',
    marketing: false,
  },
  cod_out_for_delivery: {
    label: 'COD out for delivery',
    description:
      'Cash-on-delivery orders when the courier is out for delivery. Use a template that tells the customer how much to keep ready. If off, COD orders use "Out for delivery".',
    marketing: false,
  },
  order_delivered: {
    label: 'Delivered',
    description:
      'When the carrier marks the shipment delivered. Good moment to ask for a review.',
    marketing: false,
  },
  feedback_request: {
    label: 'Feedback request',
    description:
      'Asks how the order went, a few days after it was delivered. Set the delay in days on the step. Treated as marketing, so opted-out customers are skipped.',
    marketing: true,
  },
  reorder_reminder: {
    label: 'Reorder reminder',
    description:
      'Nudges the customer to buy again, a few weeks after delivery. Set the delay in days on the step. Must be a Marketing template; opted-out customers are skipped.',
    marketing: true,
  },
  order_cancelled: {
    label: 'Order cancelled',
    description: 'When the order is cancelled.',
    marketing: false,
  },
  abandoned_checkout: {
    label: 'Abandoned cart',
    description:
      'Reminder with the checkout link when a customer leaves without paying. Must be a Marketing template; customers who opted out are skipped.',
    marketing: true,
  },
};

/** Shopify webhook topics each connection needs, and what they drive. */
export const SHOPIFY_TOPICS = [
  {
    topic: 'orders/create',
    adminName: 'Order creation',
    drives: 'Order placed, COD order placed',
  },
  {
    topic: 'orders/cancelled',
    adminName: 'Order cancellation',
    drives: 'Order cancelled',
  },
  {
    topic: 'fulfillments/create',
    adminName: 'Fulfillment creation',
    drives: 'Order shipped',
  },
  {
    topic: 'fulfillments/update',
    adminName: 'Fulfillment update',
    drives: 'Out for delivery, COD out for delivery, Delivered',
  },
  {
    topic: 'checkouts/create',
    adminName: 'Checkout creation',
    drives: 'Abandoned cart',
  },
  {
    topic: 'checkouts/update',
    adminName: 'Checkout update',
    drives: 'Abandoned cart',
  },
] as const;

// ------------------------------------------------------------
// Template variables
// ------------------------------------------------------------

export interface MessageContext {
  customer_name: string | null;
  customer_full_name: string | null;
  order_number: string | null;
  order_total: string | null;
  items: string | null;
  payment_method: string | null;
  amount_due: string | null;
  amount_paid: string | null;
  shipping_address: string | null;
  order_status_url: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  courier: string | null;
  checkout_url: string | null;
  /**
   * Always null here — a Razorpay payment link can't exist until the
   * send actually happens, so this is never looked up from context.
   * `dispatchScheduled()` resolves it live when a step maps its URL
   * button to this variable — for an order (balance due) or, on an
   * `abandoned_checkout` step, the cart's own total (see
   * `lib/shopify/balance-payment.ts`'s `resolveCheckoutPaymentUrl`).
   * Kept in `MessageContext` only so it has a place in
   * `SHOPIFY_VARIABLES` and the button-mapping dropdown.
   */
  balance_payment_url: string | null;
  /**
   * The product page of the order's first line item, as a path only
   * (e.g. "products/black-oversized-tee") — resolved from the account's
   * own synced catalog (migration 076), matched on Shopify variant id.
   * Null when the catalog has no row for that variant (store sync never
   * run, or the product was removed since).
   */
  product_url: string | null;
  shop_name: string | null;
}

export type ShopifyVariable = keyof MessageContext;

export const SHOPIFY_VARIABLES: {
  key: ShopifyVariable;
  label: string;
  example: string;
}[] = [
  { key: 'customer_name', label: 'Customer first name', example: 'Priya' },
  {
    key: 'customer_full_name',
    label: 'Customer full name',
    example: 'Priya Sharma',
  },
  { key: 'order_number', label: 'Order number', example: '#1001' },
  { key: 'order_total', label: 'Order total', example: '1,299' },
  { key: 'items', label: 'Items', example: '2 × Kurta, 1 × Dupatta' },
  {
    key: 'payment_method',
    label: 'Payment method',
    example: 'Cash on Delivery (COD)',
  },
  {
    key: 'amount_due',
    label: 'Amount due on delivery',
    example: '1,799',
  },
  {
    key: 'amount_paid',
    label: 'Amount paid',
    example: '200',
  },
  {
    key: 'shipping_address',
    label: 'Delivery address',
    example: '12 MG Road, Indiranagar, Bengaluru, Karnataka, 560038, India',
  },
  {
    key: 'order_status_url',
    label: 'Order status link',
    example: 'https://shop.example/orders/abc',
  },
  { key: 'tracking_number', label: 'Tracking number', example: 'AWB123456789' },
  {
    key: 'tracking_url',
    label: 'Tracking link',
    example: 'https://track.example/AWB123456789',
  },
  { key: 'courier', label: 'Courier', example: 'Delhivery' },
  {
    key: 'checkout_url',
    label: 'Checkout (cart) link',
    example: 'https://shop.example/checkouts/xyz',
  },
  {
    key: 'balance_payment_url',
    label: 'Razorpay payment link (balance due, or cart total on an abandoned-cart step)',
    example: 'i/AbCdEfG',
  },
  {
    key: 'product_url',
    label: 'Product link',
    example: 'products/black-oversized-tee',
  },
  { key: 'shop_name', label: 'Store name', example: 'My Store' },
];

export function isShopifyVariable(value: unknown): value is ShopifyVariable {
  return (
    typeof value === 'string' && SHOPIFY_VARIABLES.some((v) => v.key === value)
  );
}

// ------------------------------------------------------------
// Dynamic URL buttons
// ------------------------------------------------------------

/**
 * The variables that hold a link, and so can fill a URL button's
 * {{1}}. The other variables (names, totals, item lists) would produce
 * a nonsense URL, so the mapping dropdown only offers these.
 */
export const URL_BUTTON_VARIABLES: readonly ShopifyVariable[] = [
  'checkout_url',
  'order_status_url',
  'tracking_url',
  'balance_payment_url',
  'product_url',
] as const;

export function isUrlButtonVariable(
  value: unknown
): value is ShopifyVariable {
  return (
    isShopifyVariable(value) &&
    (URL_BUTTON_VARIABLES as readonly string[]).includes(value)
  );
}

export type UrlButtonParam =
  | { ok: true; value: string }
  | { ok: false; reason: string };

/**
 * Turn a full URL into the path suffix a dynamic URL button expects.
 *
 * A template button is registered with Meta as a fixed prefix plus one
 * variable — `https://momperfume.in/{{1}}` — and the send supplies only
 * what goes after the prefix. Handing Meta the whole URL would produce
 * `https://momperfume.in/https://momperfume.in/checkouts/abc`, so the
 * origin has to come off.
 *
 * It only comes off if it actually matches the button's own domain.
 * Shopify hands out links on several hosts — the store's myshopify.com
 * domain, the custom domain, and a courier's tracking domain that is
 * nobody's store — and silently stripping a mismatched origin would
 * send the customer to a URL on the wrong site that happens to parse.
 * A mismatch is therefore an error the caller logs and skips, never a
 * best-effort guess.
 *
 * Returns the path WITHOUT a leading slash, because the button prefix
 * in practice ends with one.
 */
export function urlButtonParam(
  rawUrl: string | null | undefined,
  buttonUrl: string | null | undefined
): UrlButtonParam {
  const value = (rawUrl ?? '').trim();
  if (!value) {
    return { ok: false, reason: 'Shopify did not provide this link' };
  }

  let link: URL;
  try {
    link = new URL(value);
  } catch {
    return { ok: false, reason: `"${value}" is not a valid URL` };
  }

  // No button prefix to compare against (manually-written template, or
  // a button whose URL we couldn't read): pass the path through. There
  // is no domain to mismatch, so nothing to protect against.
  const prefix = (buttonUrl ?? '').trim();
  if (!prefix) {
    return { ok: true, value: pathSuffix(link) };
  }

  let button: URL;
  try {
    // The prefix contains `{{1}}`, which is not URL-legal; chop the
    // placeholder before parsing so only the origin + fixed path is left.
    button = new URL(prefix.replace(/\{\{\s*\d+\s*\}\}/g, ''));
  } catch {
    return { ok: true, value: pathSuffix(link) };
  }

  if (!sameHost(link.hostname, button.hostname)) {
    return {
      ok: false,
      reason: `Link is on ${link.hostname} but the template's button points at ${button.hostname}`,
    };
  }

  // Also drop the button's own fixed path, if it has one — a button of
  // `https://shop.in/track/{{1}}` wants just the bit after /track/.
  const fixed = button.pathname.replace(/\/+$/, '');
  let path = pathSuffix(link);
  if (fixed && fixed !== '/') {
    const fixedNoSlash = fixed.replace(/^\/+/, '');
    if (path === fixedNoSlash) {
      path = '';
    } else if (path.startsWith(`${fixedNoSlash}/`)) {
      path = path.slice(fixedNoSlash.length + 1);
    }
  }

  if (!path) {
    return { ok: false, reason: 'Link has nothing after the button prefix' };
  }
  return { ok: true, value: path };
}

/** Path + query + hash, with no leading slash. */
function pathSuffix(url: URL): string {
  return `${url.pathname}${url.search}${url.hash}`.replace(/^\/+/, '');
}

/** Treat `shop.in` and `www.shop.in` as the same host. */
function sameHost(a: string, b: string): boolean {
  const norm = (h: string) => h.toLowerCase().replace(/^www\./, '');
  return norm(a) === norm(b);
}

/** Example context for test sends from Settings. */
export const SAMPLE_CONTEXT: MessageContext = Object.fromEntries(
  SHOPIFY_VARIABLES.map((v) => [v.key, v.example])
) as unknown as MessageContext;

/**
 * Body parameters for a send. Meta rejects empty text parameters, so a
 * value Shopify didn't provide becomes "-".
 */
export function resolveBodyParams(
  variables: ShopifyVariable[],
  ctx: MessageContext
): string[] {
  return variables.map((key) => {
    const value = ctx[key];
    return value && value.trim() ? value.trim() : '-';
  });
}

/** Highest {{n}} in a template body = number of body variables. */
export function countBodyVariables(
  bodyText: string | null | undefined
): number {
  let max = 0;
  for (const match of (bodyText ?? '').matchAll(/\{\{\s*(\d+)\s*\}\}/g)) {
    max = Math.max(max, Number(match[1]));
  }
  return max;
}

// ------------------------------------------------------------
// Payload helpers (Shopify webhook JSON)
// ------------------------------------------------------------

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = Record<string, any>;

function str(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s ? s : null;
}

export function formatMoney(amount: unknown, currency: unknown): string | null {
  const value = Number(amount);
  const code = str(currency);
  if (!Number.isFinite(value)) return null;
  if (!code) return value.toFixed(2);
  try {
    return new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en', {
      style: 'currency',
      currency: code,
    }).format(value);
  } catch {
    return `${code} ${value.toFixed(2)}`;
  }
}

export function summarizeItems(lineItems: unknown, max = 3): string | null {
  if (!Array.isArray(lineItems) || lineItems.length === 0) return null;
  const parts = lineItems
    .slice(0, max)
    .map(
      (li: Json) => `${Number(li.quantity) || 1} × ${str(li.title) ?? 'item'}`
    );
  const more = lineItems.length - max;
  return more > 0 ? `${parts.join(', ')} +${more} more` : parts.join(', ');
}

/**
 * The Shopify variant id of the order's first line item, for looking up
 * that product in the account's own synced catalog (`products.source_id`
 * — migration 076/077 stores one row per variant, not per product; see
 * flattenShopifyAdmin/flattenShopifyPublic). Null when there's no first
 * item, or it isn't a real product line (e.g. a tip or a custom charge).
 */
export function firstLineItemVariantId(lineItems: unknown): string | null {
  if (!Array.isArray(lineItems) || lineItems.length === 0) return null;
  const first = lineItems[0] as Json;
  return str(first?.variant_id);
}

/** Every line item's Shopify variant id, for a stock check against the account's own synced catalog. */
export function lineItemVariantIds(lineItems: unknown): string[] {
  if (!Array.isArray(lineItems)) return [];
  return lineItems
    .map((li: Json) => str(li?.variant_id))
    .filter((id): id is string => id !== null);
}

/** Path + query, no leading slash — "products/black-oversized-tee". Null if not a URL. */
export function pathOnlyFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const path = `${u.pathname}${u.search}`.replace(/^\/+/, '');
    return path || null;
  } catch {
    return null;
  }
}

/**
 * The delivery address as one comma-separated line.
 *
 * One line, deliberately: Meta rejects a body parameter containing a
 * newline, a tab, or a run of more than four spaces, and shoppers type
 * newlines into address1 all the time. So every field is squashed
 * before it is joined — a multi-line address here would fail the send
 * rather than look untidy.
 *
 * The recipient's name is left out: `customer_name` and
 * `customer_full_name` already cover it, and most templates put the
 * name in the greeting, so repeating it inside the address reads badly.
 */
export function formatAddress(address: unknown): string | null {
  if (!address || typeof address !== 'object') return null;
  const a = address as Record<string, unknown>;
  const clean = (v: unknown) =>
    typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';

  const city = clean(a.city);
  const province = clean(a.province);
  const parts = [
    clean(a.address1),
    clean(a.address2),
    city,
    // Indian cities routinely repeat as the state ("Delhi, Delhi").
    province.toLowerCase() === city.toLowerCase() ? '' : province,
    clean(a.zip),
    clean(a.country),
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(', ') : null;
}

// ------------------------------------------------------------
// Crawler traffic
// ------------------------------------------------------------

/**
 * Bot domains. Matched on the domain itself or any subdomain of it.
 *
 * `joonix.net` is Google's own bot domain; its checkout crawler uses
 * addresses like `johnsmith003@storebotmail.joonix.net`.
 */
const BOT_EMAIL_DOMAINS = ['joonix.net'];

/**
 * Numbers a crawler types because the checkout form insists on one.
 * National form, as Shopify sends it. A second net behind the email
 * check, for a crawler that changes its address but not its form data.
 */
const BOT_PHONES = ['08067218000']; // Shopify India's support line

/**
 * True for a checkout driven by an automated price/stock crawler rather
 * than a person.
 *
 * Google Shopping verifies a store's prices and availability by walking
 * a real checkout: it fills in a throwaway name, a @joonix.net address
 * and — because the form demands one — Shopify's own support number,
 * then abandons the cart. Those carts are abandoned by design. Chasing
 * them sends cart reminders to a landline that isn't on WhatsApp, which
 * costs template sends, pollutes the recovery numbers in Settings, and
 * earns a run of "undeliverable" failures against the sender's quality
 * rating.
 *
 * Only checkouts are filtered. A crawler never completes payment, so an
 * order with one of these addresses would be real and the merchant
 * should still see it.
 */
export function isAutomatedCheckout(resource: Json): boolean {
  const email = str(resource.email) ?? str(resource.customer?.email);
  const domain = email?.split('@')[1]?.toLowerCase();
  if (
    domain &&
    BOT_EMAIL_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`))
  ) {
    return true;
  }

  const digits = contactPhoneOf(resource).phone?.replace(/\D/g, '');
  return (
    !!digits &&
    BOT_PHONES.some((p) => {
      const national = p.replace(/^0+/, '');
      return digits === p || digits.endsWith(national);
    })
  );
}

/** Where the customer's phone and country live on an order or checkout. */
export function contactPhoneOf(resource: Json): {
  phone: string | null;
  countryCode: string | null;
} {
  const candidates = [
    { phone: resource.phone, country: resource.shipping_address?.country_code },
    {
      phone: resource.customer?.phone,
      country: resource.customer?.default_address?.country_code,
    },
    {
      phone: resource.shipping_address?.phone,
      country: resource.shipping_address?.country_code,
    },
    {
      phone: resource.billing_address?.phone,
      country: resource.billing_address?.country_code,
    },
    {
      phone: resource.customer?.default_address?.phone,
      country: resource.customer?.default_address?.country_code,
    },
    {
      phone: resource.destination?.phone,
      country: resource.destination?.country_code,
    },
  ];
  for (const c of candidates) {
    const phone = str(c.phone);
    if (phone) {
      return {
        phone,
        countryCode:
          str(c.country) ??
          str(resource.shipping_address?.country_code) ??
          str(resource.billing_address?.country_code),
      };
    }
  }
  return { phone: null, countryCode: null };
}

export function customerNamesOf(resource: Json): {
  first: string | null;
  full: string | null;
} {
  const first =
    str(resource.customer?.first_name) ??
    str(resource.shipping_address?.first_name) ??
    str(resource.billing_address?.first_name);
  const last =
    str(resource.customer?.last_name) ??
    str(resource.shipping_address?.last_name) ??
    str(resource.billing_address?.last_name);
  return { first, full: [first, last].filter(Boolean).join(' ') || null };
}

export function isCashOnDelivery(order: Json): boolean {
  const gateways: unknown[] = Array.isArray(order.payment_gateway_names)
    ? order.payment_gateway_names
    : [order.gateway];
  return gateways.some((g) =>
    /cash on delivery|\bcod\b/i.test(String(g ?? ''))
  );
}

export function paymentMethodOf(order: Json): string | null {
  const gateways = Array.isArray(order.payment_gateway_names)
    ? order.payment_gateway_names
    : [];
  return str(gateways.filter(Boolean).join(', ')) ?? str(order.gateway);
}

/**
 * Should a fulfillment event use the COD-specific template rather than
 * the plain one? Either signal is enough: a not-yet-fully-paid order
 * (`financial_status`) or a Cash on Delivery gateway. `paymentMethod`
 * is the already-formatted string `paymentMethodOf()` produces — by
 * fulfillment time there is no live webhook payload to re-derive it
 * from, only what was persisted on the order at orders/create.
 */
export function isCodOrPartiallyPaid(
  financialStatus: unknown,
  paymentMethod: unknown
): boolean {
  const status = String(financialStatus ?? '').toLowerCase();
  if (status === 'pending' || status === 'partially_paid') return true;
  return isCashOnDelivery({ gateway: paymentMethod });
}

function toFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Plain rupee amount, no currency symbol, no decimals, e.g. "1,799" —
 * the house style for every Shopify money variable except `order_total`
 * historically (which is now aligned to it too, see `plainOrderTotal`).
 * Templates supply their own ₹ in the body text.
 */
function formatRupeeNumber(value: number): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(
    Math.round(value)
  );
}

/** Outstanding balance in rupees, or null when it can't be determined. */
function outstandingAmount(
  totalOutstanding: unknown,
  total: unknown,
  totalReceived: unknown
): number | null {
  const outstanding = toFiniteNumber(totalOutstanding);
  if (outstanding !== null) return Math.max(0, outstanding);
  const totalNum = toFiniteNumber(total);
  if (totalNum === null) return null;
  const received = toFiniteNumber(totalReceived) ?? 0;
  return Math.max(0, totalNum - received);
}

/**
 * "Amount due on delivery" — the order's `total_outstanding`, formatted
 * without a currency symbol (the template already has ₹) and without
 * decimals, e.g. "1,799". Falls back to total minus what's already
 * been received when `total_outstanding` isn't on the payload.
 */
export function amountDueOf(
  totalOutstanding: unknown,
  total: unknown,
  totalReceived: unknown
): string | null {
  const outstanding = outstandingAmount(totalOutstanding, total, totalReceived);
  return outstanding === null ? null : formatRupeeNumber(outstanding);
}

/**
 * "Amount paid" — what the customer has already paid online. Prefers
 * Shopify's own `total_received`; falls back to total minus outstanding
 * when that isn't on the payload. Formatted like `amount_due`: plain
 * number, no ₹, no decimals, e.g. "200".
 */
export function amountPaidOf(
  totalReceived: unknown,
  totalOutstanding: unknown,
  total: unknown
): string | null {
  const received = toFiniteNumber(totalReceived);
  if (received !== null) return formatRupeeNumber(Math.max(0, received));
  const totalNum = toFiniteNumber(total);
  if (totalNum === null) return null;
  const outstanding = toFiniteNumber(totalOutstanding) ?? 0;
  return formatRupeeNumber(Math.max(0, totalNum - outstanding));
}

/**
 * Outstanding balance in paise (integer), for handing to Razorpay's
 * amount field. Null when there's nothing usable to charge — zero or
 * negative balance included, since there is nothing left to collect.
 */
export function outstandingPaise(
  totalOutstanding: unknown,
  total: unknown,
  totalReceived: unknown
): number | null {
  const outstanding = outstandingAmount(totalOutstanding, total, totalReceived);
  if (outstanding === null || outstanding <= 0) return null;
  return Math.round(outstanding * 100);
}

/** `order_total`, as a plain number with no currency symbol, e.g. "1,299". */
export function plainOrderTotal(amount: unknown): string | null {
  const value = toFiniteNumber(amount);
  return value === null ? null : formatRupeeNumber(value);
}

export function trackingOf(fulfillment: Json): {
  number: string | null;
  url: string | null;
  company: string | null;
} {
  return {
    number:
      str(fulfillment.tracking_number) ??
      str(fulfillment.tracking_numbers?.[0]),
    url: str(fulfillment.tracking_url) ?? str(fulfillment.tracking_urls?.[0]),
    company: str(fulfillment.tracking_company),
  };
}

/** Map a fulfillment's carrier status to our event, if it's one we notify on. */
export function shipmentStatusEvent(status: unknown): ShopifyEvent | null {
  const s = String(status ?? '').toLowerCase();
  if (s === 'out_for_delivery') return 'out_for_delivery';
  if (s === 'delivered') return 'order_delivered';
  return null;
}

export function orderContext(
  order: Json,
  shopName: string | null
): MessageContext {
  const names = customerNamesOf(order);
  const fulfillment = Array.isArray(order.fulfillments)
    ? order.fulfillments.at(-1)
    : null;
  const tracking = fulfillment
    ? trackingOf(fulfillment)
    : { number: null, url: null, company: null };
  return {
    customer_name: names.first,
    customer_full_name: names.full,
    order_number:
      str(order.name) ?? (order.order_number ? `#${order.order_number}` : null),
    order_total: plainOrderTotal(order.total_price),
    items: summarizeItems(order.line_items),
    payment_method: paymentMethodOf(order),
    amount_due: amountDueOf(
      order.total_outstanding,
      order.total_price,
      order.total_received
    ),
    amount_paid: amountPaidOf(
      order.total_received,
      order.total_outstanding,
      order.total_price
    ),
    shipping_address: formatAddress(order.shipping_address),
    order_status_url: str(order.order_status_url),
    tracking_number: tracking.number,
    tracking_url: tracking.url,
    courier: tracking.company,
    checkout_url: null,
    balance_payment_url: null,
    // Resolved separately, after this call, by whoever has DB access —
    // see firstLineItemVariantId() and process.ts's resolveProductUrl().
    product_url: null,
    shop_name: shopName,
  };
}

export function checkoutContext(
  checkout: Json,
  shopName: string | null
): MessageContext {
  const names = customerNamesOf(checkout);
  return {
    customer_name: names.first,
    customer_full_name: names.full,
    order_number: null,
    order_total: plainOrderTotal(checkout.total_price),
    items: summarizeItems(checkout.line_items),
    payment_method: null,
    // Nothing is owed or paid on a checkout that was never completed.
    amount_due: null,
    amount_paid: null,
    // Usually null on an abandoned checkout — the shopper left before
    // the address step. resolveBodyParams turns that into "-".
    shipping_address: formatAddress(checkout.shipping_address),
    order_status_url: null,
    tracking_number: null,
    tracking_url: null,
    courier: null,
    checkout_url: str(checkout.abandoned_checkout_url),
    balance_payment_url: null,
    product_url: null,
    shop_name: shopName,
  };
}
