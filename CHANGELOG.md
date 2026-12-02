# Changelog

User-visible changes in `wacrm`. Self-hosters: when pulling an update,
check this file for any **migration required** notes and apply the
matching SQL files from `supabase/migrations/` against your Supabase
project before restarting the app.

Versions follow [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Pre-1.0, `MINOR` bumps cover new modules; `PATCH` bumps cover bug fixes
and polish.

## [Unreleased]

**Migration required:** `082_shopify_pending_installs.sql`,
`085_broadcast_retries_webhook_deliveries.sql`, `086_broadcast_pricing.sql`,
`093_shopify_message_steps.sql`, `097_management_fee.sql`,
`098_sla_escalation.sql`,
`099_install_source.sql`, `100_ai_credits.sql`,
`101_credit_low_notification.sql`, `102_shopify_app_billing.sql`,
`103_ai_monthly_quota_and_plan_limits.sql`,
`104_shopify_cod_out_for_delivery.sql`,
`105_shopify_balance_payment_link.sql`,
`106_partner_commission_default_40.sql`,
`107_shopify_checkout_product_url.sql`, `108_razorpay_webhook_id.sql`,
`109_catalog_collections_source_and_domain.sql`,
`110_meta_purchase_events.sql`, `111_chatbot_knowledge_sources.sql`.

### Added

- **WhatsApp Ads page, with a full "click to money" funnel** (2 Dec 2026,
  sidebar → WhatsApp Ads): leads by ad/post in a date range, whether each got
  a reply, and a "Needs a reply" list sorted oldest-first — every one of those
  leads cost real ad spend. A visual funnel shows Leads → Replied → Paid →
  Delivered with drop-off between stages; Ad spend sits at the top as an
  honestly-locked stage (needs the Meta Marketing API — a separate permission
  and app review, not built) rather than guessed at. Admins and owners also
  see paid count and revenue per ad, from Send Purchase to Meta's log
  (migration 110), and a Delivered count from completed WhatsApp orders
  (Shopify order delivery isn't wired into this yet). No new migration — built
  entirely on `contacts` (migration 062), `meta_purchase_events` and
  `whatsapp_orders`. First of a tiered plan; later tiers (real ad spend/ROAS,
  AI-flagged underperforming ads) are a separate, bigger scope and weren't
  started — see `TODO.md`.
- **AI chatbot knowledge base from a website URL or an uploaded PDF**
  (1 Dec 2026): until now the only way in was pasting text by hand.
  Settings → AI chatbot now has a website URL field with a **Fetch**
  button and a PDF upload — both are genuinely fetched/read (an SSRF-safe
  fetch for the URL, Gemini's native PDF reading for the upload, the same
  mechanism already used for voice notes) and Gemini extracts the
  business-relevant text, which merges with any pasted text at reply
  time (chatbot replies, the "Test the bot" panel, and AI voice calls all
  use the same merged knowledge base). Each source gets its own 20,000-
  character budget and its own last-fetched/error status, so a failed
  re-fetch never wipes out what was already working; combined, all three
  sources together are capped at 60,000 characters. A 30-second cooldown
  per source stops accidental double-clicks from spamming Gemini calls.
  Migration 111.
- **Send Purchase to Meta — Click-to-WhatsApp ad sales now attribute in
  Ads Manager** (1 Dec 2026): file-upload matching by phone number only
  caught a fraction of real sales. A sale marked in Repeat Grow — a
  "Paid client" tag, the new "Mark as paid" button in a chat (₹799
  default, editable), or a Razorpay payment link being paid — now sends
  a Purchase event to Meta's Conversions API for Business Messaging,
  carrying the `ctwa_clid` already captured from the customer's first
  ad-referral message (migration 062). Skipped quietly (and logged) for
  a contact that never came from an ad, or while off by default in
  **Settings → WhatsApp → Send Purchase to Meta**, where the Meta
  dataset id, the on/off toggle, a "Send test event" button and a log of
  every send live. Retries 3 times on failure. A contact's panel shows
  whether their purchase was sent. One-off backfill script for contacts
  already tagged "Paid client" before this shipped:
  `scripts/meta-capi-backfill-paid-clients.mjs`. Migration 110.
- **A second Shopify app for fast merchant onboarding during App Store
  review** (1 Dec 2026): the public app's App Store submission can take
  weeks to clear, and the manual webhook connection (no app, no review)
  takes a new merchant about 30 minutes to set up by hand. A separate
  Custom-distribution Shopify app ("Repeat Grow Fast Onboarding") now
  lets the team generate a one-click install link per merchant from the
  Shopify Partner Dashboard, reusing the exact same OAuth code as the
  public app. `src/lib/shopify/config.ts`'s `shopifyAppCredentials()`
  takes a `'public' | 'custom'` variant; `/api/integrations/shopify/install`
  picks `custom` from `?variant=custom` (a Shopify-signed request — the
  real App Store / reviewer entry point — always forces `public`, since
  a Custom app has no listing to redirect from), and `/callback` recovers
  which app a given OAuth round-trip used from a prefix on the existing
  `state` cookie, no new cookies needed. Needs `SHOPIFY_CUSTOM_API_KEY` /
  `SHOPIFY_CUSTOM_API_SECRET` set on the server (optional; the public app
  keeps working exactly as before if they're unset). Shopify's Custom
  apps only install on one store (or stores in the same Plus
  organization) and, since 20 Nov 2026, need an IP allowlist before
  installing outside your own Partner org — both are set up on the
  "Repeat Grow Fast Onboarding" app already. No migration.
- **AI chatbot sends real WhatsApp product cards from the catalog** (30
  Nov 2026): until now the chatbot could only answer from the text
  knowledge base. When a customer is browsing or asking about products,
  it now searches the catalog (by collection name, then category, then
  free text) and sends 3–5 cards (image, name, price, link), reusing the
  same send path as the manual catalog-share button. A public-sync
  store's real Shopify collections are synced into `catalog_collections`
  automatically on every product sync (manual or the 30-minute
  auto-sync), tagged so they never collide with a merchant's own
  hand-built lists, and `shopify_stores.storefront_domain` lets a
  product link use the merchant's real storefront domain instead of the
  raw `*.myshopify.com` one. Migration 109.
- **Razorpay webhook configured automatically, no manual dashboard
  paste** (29 Nov 2026): connecting a Razorpay account now creates the
  webhook via Razorpay's own API (events `payment_link.paid`,
  `payment_link.expired`, `payment_link.cancelled`, `payment.failed`)
  instead of asking the merchant to copy a URL and secret into their
  Razorpay dashboard by hand. "New webhook secret" and disconnecting now
  update or delete that same webhook instead of leaving an orphan. Falls
  back to the old manual paste-it-yourself flow if the auto-create call
  fails, so nothing breaks for an account Razorpay's API won't cooperate
  with. Migration 108.
- **Shopify "Product link" button variable for abandoned carts** (26 Nov
  2026): every other Shopify event resolves `product_url` inline from the
  live webhook payload; an abandoned cart can't, since the cron that
  sends it runs minutes to hours after the raw payload is gone. It's now
  resolved once when the checkout is first seen and carried on the row
  for the cron to read back. Migration 107.
- **Default partner commission raised to 40%** (26 Nov 2026): new partner
  applications default to a 40% commission rate instead of 20% (existing
  partners keep whatever rate they already had; an admin can still
  override any partner's rate individually). Migration 106.
- **Order total without ₹, "Amount paid", and a Razorpay link for the COD
  balance** (26 Nov 2026): Shopify's "Order total" variable is now a plain
  number ("1,299") instead of a currency string — templates already had
  their own ₹, so messages were showing "₹₹1,299.00". New "Amount paid"
  variable (total minus outstanding, same plain-number style). A
  message's button can now be mapped to "Payment link for balance":
  sending it creates a Razorpay payment link for whatever's still owed on
  a COD or partially-paid order (48-hour expiry, order number in the
  notes), and once Razorpay confirms the payment the Shopify order is
  marked paid and tagged "cod-to-prepaid". Needs the store's own Razorpay
  connection (**Orders & payments**) and the `write_orders` Shopify
  scope — already-connected stores get the usual reconnect prompt once
  that scope is deployed. Migration 105.
- **"COD out for delivery" automatic message** (25 Nov 2026): a new
  Shopify event slot, alongside the existing "COD order placed", for when
  a cash-on-delivery order is handed to the courier. Falls back to the
  plain "Out for delivery" steps if switched off, same as "COD order
  placed" falls back to "Order placed". New "Amount due on delivery"
  variable. Migration 104.
- **AI chatbot and voice calls bill per month, not per day; plan limits
  matched to the November 2026 pricing sheet** (25 Nov 2026): chatbot
  replies and voice-agent minutes now reset every billing month instead
  of daily, as the official pricing sheet specifies. Contacts, broadcasts
  and custom fields are unlimited on every plan; team members moved to
  3/5/10/unlimited; automation flows became chatbot-flow limits of
  2/unlimited/unlimited/unlimited. Migration 103.
- **Shopify App Store merchants actually billed through Shopify's Billing
  API** (20 Nov 2026): `install_source` (migration 099) could tell a
  Shopify App Store account apart, but nothing created a real Shopify
  `AppSubscription` for it — this does, so requirement 1.2.1 is met end to
  end rather than just flagged. Migration 102.
- **Measured management fee on WhatsApp spend** (10 Nov 2026): Repeat Grow
  can charge an account a percentage "campaign management fee" on top of
  what Meta bills them — Meta bills the business directly, so the fee is
  measured here (from the count of billable messages Meta's own status
  webhook reported, priced at a published rate card) and invoiced
  separately, auditable line by line rather than estimated. Rate is
  `accounts.management_fee_percent`, 0 by default (every existing
  account); the rate card (`message_rates`) starts empty on purpose, so
  an unset rate says "rate not set" instead of silently guessing. Shopify
  App Store accounts have it withheld per requirement 1.2.1. Migration 097.
- **Warning before the AI stops** (10 Nov 2026): the owners and admins of
  an account get a notification when its AI credits are running low, and
  again if they run out — so a paused chatbot is never the first sign.
  Warned once per descent, not per message; topping up re-arms it. The
  "out" message names what still works, because pausing AI is not an
  outage. Migration 101.
- **AI credits** (9 Nov 2026): AI usage now draws on a credit balance that
  can be topped up, instead of only a daily cap that resets. Each plan
  includes credits per 30-day cycle, Repeat Grow support can add more from
  the account page, and **Settings → Billing** shows the balance beside a
  rate card — what a chatbot reply, a summary, a lead score and an AI call
  each cost, and how many of each the balance still buys. When credits run
  out the AI pauses and chats wait for the team, so no customer is lost;
  the inbox, broadcasts and everything else keep working.

  Each plan's allowance is a **safety ceiling**, not pricing: at least 31
  days of that plan's existing AI daily caps, so switching enforcement on
  cannot restrict an account more than the caps already do. Lower them
  once real consumption is known — `credit_ledger` records every spend.
  The daily caps still apply alongside. Migration 100.
- **Accounts record where they came from** (9 Nov 2026): `install_source`
  is `shopify_app_store` for an account that arrived through Shopify's own
  signed entry point, and `website` for everyone else — which is every
  existing account, so they are grandfathered by the default and no cut-off
  date is needed. Groundwork for Shopify App Store requirement 1.2.1, which
  requires App Store merchants to be billed through Shopify's Billing API
  while everyone else keeps paying us directly. Nothing is gated on it yet.
  Migration 099.

- **Delivery address as a template variable** (9 Nov 2026): Shopify
  automations can put the shipping address in a message — the common
  missing piece in an order-confirmation template. Sent as one
  comma-separated line, because Meta rejects a parameter containing a
  newline and shoppers type newlines into their address constantly. It is
  the fulfillment's own destination on shipping events, and usually empty
  on an abandoned cart (the shopper left before the address step).
- **Multi-step Shopify automations** (9 Nov 2026): an event is now a
  sequence of steps, each with its own template, delay and dynamic
  URL-button mapping, sent from a queue rather than off the webhook.
  Delays apply to every event, not just abandoned cart, and `0` means
  send immediately. Migration 093.
- **Nothing-gets-missed inbox** (9 Nov 2026): an **Overdue** filter lists
  every chat past your reply target, fetching the ones on pages the list
  has not loaded — which is exactly where a forgotten chat hides. Plus
  optional **repeat reminders** (Settings → Business hours): a chat still
  unanswered is raised up to 3 more times at your chosen interval, and
  from the second reminder your owners/admins are told too, in case the
  assigned agent is away. Replying stops them immediately; the interval
  honours "only count business hours". Default off. The "SLA breached"
  badge now reads **Overdue**. Migration 098.
- **Reports → Overdue replies** (9 Nov 2026): overdue now, chats that went
  overdue in the range, how many were never answered, how many needed a
  reminder or an escalation, and the average / median time from going
  overdue to the first human reply. The **daily summary email** now carries
  the overdue count as well. Migration 098.

- **WhatsApp spend page** (24 Oct 2026, sidebar → WhatsApp spend, admins):
  Meta's charges by day and category, paid vs free messages, whether a
  payment method is linked, payment warnings and 131042 failures, messages
  sent / delivered / read / failed, failures grouped by error code, and
  **cost per broadcast** (billable messages × average cost per category).
  Cards are still managed in Meta; the page links there. Migration 086.
- **Broadcast retries** (24 Oct 2026): temporary failures (rate limits,
  timeouts, Meta outages) are retried after 1, 5 and 15 minutes before a
  recipient is marked failed. Migration 085.
- **Webhook retries and delivery log** (24 Oct 2026): outbound webhooks
  are retried after 1 min, 5 min, 30 min, 2 h and 6 h; every try is
  logged at `GET /api/v1/webhooks/{id}/deliveries` (14 days). Migration 085.
- **Blue ticks and typing** (24 Oct 2026): opening a chat marks messages
  read on WhatsApp; customers see "typing…" while an agent or the AI
  chatbot is replying.
- **Failure reasons in the inbox** (24 Oct 2026): hover the red ✕ on a
  failed message for Meta's error code and what to do.
- **Shared contact cards** (24 Oct 2026): vCards customers send show as
  name, numbers and email.
- **Media headers from the inbox** (24 Oct 2026): image / video / document
  header templates ask for the file link; the file is uploaded to Meta and
  sent as a media ID, so slow hosts no longer cause error 131053.

- **WooCommerce one-click connect + WordPress plugin** (24 Oct 2026): connect
  a store (https) from Repeat Grow or from the new *Repeat Grow for
  WooCommerce* plugin (WooCommerce → Repeat Grow). WooCommerce's own
  approval screen hands Repeat Grow a REST key (stored encrypted), and the
  `order.created` / `order.updated` webhooks are created automatically. New
  routes: `/woocommerce/connect`, `/api/integrations/woocommerce/authorize`,
  `/wc-auth/callback` (public, signed state) and `/setup-webhooks`. No
  migration. Plugin source in `integrations/woocommerce-plugin/`.
- **Build version label** (23 Oct 2026): the sidebar shows the version,
  short commit and IST build time, and `/api/health` returns a `version`
  block, so anyone can tell which deploy is live.
- **Meta Tech Provider** (23 Oct 2026): blog post
  `/blog/meta-tech-provider-whatsapp`, and the status is mentioned on the
  homepage, Help Center FAQ, About, footer, Organization schema and
  `llms.txt`.

- **Shopify App Store install starts OAuth immediately** (Shopify's
  "Immediately authenticates after install" check). A Shopify-signed install
  goes straight to the permission screen; if the merchant has no Repeat Grow
  session yet, the connection is parked for an hour and finished after they
  sign in or sign up (`/api/integrations/shopify/claim`).
- **Shopify order messages are free:** they keep sending after the trial or
  plan ends (the Shopify listing is "Free"). Everything else stays on plans.
- **Buttons and lists in the public API**: `POST /api/v1/messages` takes
  `type: "interactive"` with up to 3 reply buttons (optionally a photo on
  top) or a list of up to 10 rows. A tap arrives in the `message.received`
  webhook with the new `reply_id` (the button / row id); `text` is still the
  visible title. No migration needed.
- **Daily cap on AI chatbot replies** per plan (trial 200, Starter 1,000,
  Growth 5,000, Pro 15,000, Enterprise 50,000), on top of the existing
  per-chat hourly cap. Over the cap the bot stays quiet and the chat waits
  in the inbox. Uses the existing `ai_usage_daily` counter (migration 074).

### Changed

- **All broadcasts are sent by the server** (24 Oct 2026), including
  "Send now", so closing the tab no longer stops a broadcast. The
  broadcast page refreshes while sending. The demo login can't send
  broadcasts.
- **Template dry-run is off in production** (24 Oct 2026): templates are
  always really submitted to Meta on the live site.
- **Dialogs scroll on short screens** (24 Oct 2026); the Send template
  dialog keeps its buttons visible.

- **Pricing and plans** (23 Oct 2026): Starter ₹999, Growth ₹1,999, Pro
  ₹3,999 a month (10% off quarterly, 17% yearly). The pricing page,
  homepage and comparison pages now show what each plan adds: AI assistant
  on Starter, AI chatbot from Growth (3,000 replies/month), AI voice agent
  on Pro (300 min/month). These tiers are **advertised only, not
  enforced**; the existing limits are unchanged.
- **Pricing layouts** (23 Oct 2026): homepage pricing cards with limits and
  a button each; `/pricing` cards are more compact, limits first.
- **Catalog** (23 Oct 2026, from the first live test): the banner links to
  Orders & payments (`/orders`), where the catalog ID is set; a saved
  product updates its row at once and the WhatsApp column refreshes after
  the auto-sync; errors stay 12 s with a close button; skipped products say
  "Skipped" with the reason under the badge; the Sync button shows an
  account-wide "N waiting" count; the Meta permission error explains that
  the system user also needs access to the catalog.

- **Inbox:** buttons, list and link-button messages sent by a teammate (API)
  or a Flow now show as an "Interactive" bubble with the photo header, not
  as a customer's "Button reply". A Flow link-button message also stores
  "Label: link" after its text, and that link can be clicked.
- **Dashboard send route** (`/api/whatsapp/send`) returns
  `Unsupported message_type "interactive"`: buttons and lists are API-only.

### Security

- **Public demo login is restricted:** the `demo` / `demo` session can no
  longer change members, API keys, ownership, billing or account deletion,
  set up WhatsApp, send messages / broadcasts / calls / forms, or change
  integrations, payment links or short links (`src/lib/auth/demo-guard.ts`,
  enforced in `src/proxy.ts`, also for the mobile app's bearer token).
- **AI chatbot:** card numbers, OTPs, passwords and keys a customer types
  are removed before the chat history goes to Gemini.
- **Inbox:** only the link from a Flow's own settings becomes clickable in a
  bot bubble; URLs inside customer answers stay plain text.
- **Web addresses** are checked once, strictly (`src/lib/url.ts`): no
  missing host, spaces or backslashes the parser would quietly fix up.
- **Calendly** requests only ever go to `api.calendly.com` with the token.
- **Blog** JSON-LD escapes `<`, so a post title can't close the script tag.

### Fixed

- AI requests stop after 60 s (3 min for audio) instead of hanging.
- A text message of only spaces, or a non-text `content_text`, is a clean
  400 instead of a Meta error or a 500.
- Inbox images: proxied media blobs are released (memory leak), a changed
  image address no longer shows a revoked or failed image, and an empty
  address shows "Image unavailable".
- The "Template" chip and the new labels are readable on outbound (green)
  bubbles.

## [0.7.0] — 2026-10-20

**Migrations required, in order:** `078_device_push_tokens.sql`,
`079_message_error_code.sql`, `080_ai_voice_calls.sql`,
`081_ai_inbound_calls.sql`.

### Added

- **AI calls** (README → AI calls): an AI voice agent (Gemini Live, run in
  the agent's browser) places outbound WhatsApp calls from contacts, deals
  and chats, and can answer incoming calls nobody picked up. Call script,
  incoming-call script and voice in AI chatbot → AI calls; take over at any
  time; AI notes saved after every AI call; daily AI-call quota per plan.
- **One-click Call** on the Contacts list, contact panel and deal cards.
- **"WhatsApp call" template button** (`voice_call`): one tap starts a
  WhatsApp call to the business number.
- **Mobile app 1.1.0**: Calls with AI notes, Broadcasts (sent by the
  server), send a template from a contact, template previews with buttons,
  smoother UI. See `docs/MOBILE.md`.

### Fixed

- Template builder: the "Sample values" box for {{1}} could disappear,
  blocking submission.

## [0.6.0] — 2026-10-17

**Migrations required, in order:** `059_google_sheets.sql` (if not yet
applied), `060_blog.sql`, `061_security_hardening.sql`,
`062_ad_attribution.sql`, `063_woocommerce.sql`,
`064_razorpay_payment_links.sql`, `065_reports.sql`,
`066_business_hours_sla.sql`, `067_inbox_notes_mentions.sql`,
`068_segments_merge.sql`, `069_scheduled_messages_csat.sql`,
`070_audit_log.sql`, `071_inbound_hooks_alerts.sql`,
`072_shiprocket_calcom.sql`, `073_widget_shortlinks.sql`,
`074_ai_features.sql`, `075_journeys.sql`, `076_products_catalog.sql`,
`077_catalog_collections_stock.sql`. Run them with the SQL Editor or
`node scripts/run-migration.mjs <files>` (see `docs/OPERATIONS.md`). If you
re-run `063`, re-run `072` right after it (it widens the
`webhook_failures.source` check that `063` resets).

### Added

- **Blog manager** (`/admin/blog`, platform admins): write, schedule and
  publish posts with a markdown editor, live preview, image upload, SEO
  checklist and Google preview, FAQ, categories and tags. Posts are served
  at `/blog/<slug>` and listed in `/blog` and the sitemap next to the
  hand-coded posts. Migration 060.
- **Security & fraud report** (`/admin/security`): audit findings, owner
  to-do list and a scam / fake-trial prevention playbook.
- **Public demo login:** typing `demo` / `demo` on `/login` opens the demo
  workspace (server env `DEMO_LOGIN_EMAIL` / `DEMO_LOGIN_PASSWORD`; off when
  unset).
- **Catalog** (`/catalog`): product library with photos, prices and stock;
  CSV import / export (reads Shopify and WooCommerce exports); **Sync to
  WhatsApp** and **Fetch from WhatsApp** with your Meta catalog; product
  sync from Shopify and WooCommerce; inbox product picker with
  multi-product lists and saved collections; stock-aware catalog orders
  with stock reduced on payment and low-stock alerts. Migrations 076, 077.
- **Reports** (`/reports`): messaging, conversations and response times,
  agents, broadcasts, deals and orders, CSAT, date ranges and CSV export.
  Migration 065.
- **Click-to-WhatsApp ad attribution:** first ad touch saved on the
  contact, an *Ad lead* tag, and a *Lead sources* dashboard card.
  Migration 062.
- **Business hours, welcome and away messages, and first-response SLA
  alerts** with an "SLA breached" badge. Migration 066.
- **Internal notes and @mentions** in the chat thread, **bulk inbox
  actions** (assign, close, tag, mark read), and the sending agent is now
  recorded on messages. Migration 067.
- **Saved segments** (also usable as a broadcast audience), **duplicate
  finder and contact merge**. Migration 068.
- **Scheduled messages** ("Send later") and **CSAT surveys** (Great / Okay /
  Bad on chat close). Migration 069.
- **Activity log** (Settings → Activity log): append-only record of
  sensitive account actions. Migration 070.
- **WooCommerce** (order messages from signed webhooks; optional REST keys
  for product sync), **Razorpay payment links** in chats,
  **Shiprocket** shipment updates and **Cal.com** bookings and reminders.
  Migrations 063, 064, 072.
- **Inbound webhooks** (Zapier, Make, n8n, Google Forms, Typeform) and
  **team alerts** to Slack, Discord and Telegram. Migration 071.
- **Website chat widget** (one script tag) and **tracked short links** with
  click stats and QR codes. Migration 073.
- **AI suggestions:** *Suggest reply* (three drafts, never auto-sent) and an
  intent / sentiment / lead-score badge, with daily per-account caps by
  plan; sensitive data (card numbers, OTPs, passwords) is stripped before
  text reaches the model. Needs `GEMINI_KEY`. Migration 074.
- **Journeys:** date-based messages (birthdays, renewals), drip sequences
  and win-back messages, with quiet hours, frequency caps, opt-out respect
  and a dry-run audience preview. Migration 075.
- Cron tasks `scheduled-messages`, `sla-alerts`, `ai-analysis`,
  `calcom-reminders` and `journeys` (each with a heartbeat on
  `/admin/system`).
- `scripts/run-migration.mjs` to apply migrations from a developer
  machine (needs `SUPABASE_DB_URL` in `.env.local`).
- New documentation: `docs/FEATURES.md` (feature guide).

### Security

- **Sign-up abuse guard** (migration 061): disposable-email domains are
  refused and a real mailbox (Gmail dots and `+tags` collapsed) gets one
  free trial. `record_webhook_failure` is no longer callable from the
  public API.
- **Rate limits use the proxy-set client IP** (`cf-connecting-ip`,
  `x-real-ip` or the last `x-forwarded-for` entry), not the client-
  supplied first one; the duplicated per-route helpers were removed.
- **CSRF origin check** on cookie-authenticated state-changing `/api`
  requests (webhooks and API-key clients are unaffected; widget routes are
  exempt).
- Broadcast send requests are capped at 1,000 recipients.
- Shopify privacy-redact handlers only touch OAuth-connected stores.
- Automation, flow, AI chatbot and blog routes no longer return raw
  database error text.
- Dashboard contact search strips filter characters; flow settings are
  validated.

### Changed

- The signup page shows a friendly message when an email is refused by the
  sign-up guard.
- Typing a non-email in the login email box is allowed (needed for the
  `demo` login); Supabase still validates real emails.

### Removed

- **Two-factor login (TOTP)** was built during this release and then
  removed at the owner's request; no 2FA code or screens remain.

### Known gaps

See `TODO.md` ("Not built yet"): monthly broadcast cap on the direct send
API, invite / trial-send daily caps, suspend-account button, enforcing the
CSP, hiding the WhatsApp token column from viewers, webhook DNS-rebinding
guard, exposed database helper functions, captcha, Shopify `read_products`
scope for stock counts, Facebook Lead Ads, Instagram / Messenger inbox.

## [Unreleased]

### Added

- **Voice-note AI.** Under every customer voice note, **Transcribe &
  translate** shows what they said, an English translation, a summary and a
  suggested reply you can send with one click. **Migration required:**
  `supabase/migrations/058_voice_note_ai.sql`.

### Fixed

- Customers' documents and files showed as "unavailable" after the security
  hardening: links to our own media proxy are allowed again.

- **Calls page.** Every WhatsApp call in one list (Calls in the sidebar)
  with outcome, duration, who handled it and its AI call notes, plus
  filters. Recent calls in the contact panel opens the notes too, and the
  "notes saved" message has a View button. **Migration required:**
  `supabase/migrations/057_call_ai_notes.sql`.

- **AI call notes.** During a WhatsApp call, click the sparkles button on
  the call card to record it (opt-in, with a reminder to tell the
  customer). When the call ends, AI writes a summary, to-dos and a
  follow-up into the contact's notes. The recording is not stored.

- **QR & WhatsApp link generator** in Settings: a wa.me link and a
  print-ready QR code with a pre-filled first message, for shop counters,
  flyers, packaging and bios.

- **New-message alerts.** Desktop notification + chime for new customer
  messages on any page, unread count in the tab title, mute switch on the
  Notifications page. Skips chats assigned to a teammate.

### Fixed

- **Round-robin assignment now works.** It used to give every chat to the
  same person. It now skips viewers, prefers online teammates, balances
  open chats and rotates ties, and never reassigns a chat that is already
  taken.

### Added

- **AI chat summary in the inbox.** The sparkles icon in a chat header
  shows what the customer wants, key points, their language and mood, and
  a suggested next step.
- **Translate in the inbox.** Translate any customer message into English
  from its hover toolbar, and translate your reply into 14 languages
  (Hindi, Hinglish, Marathi, Tamil, Telugu and more) before sending, with
  Undo. Both need `GEMINI_KEY`.

### Changed

- **New plans and prices.** Starter ₹999, Growth ₹1,999 and a new Pro
  plan ₹3,999 per month; Enterprise is custom. Every plan can be paid
  monthly, quarterly (about 10% off) or yearly (about 17% off). Pro
  limits: 2,00,000 contacts, 1,000 broadcasts a month, 100 automations
  and flows, 100 custom fields, 50 team members. The pricing page,
  Settings → Plan & billing, reminder emails and /admin read the plans
  from `src/lib/billing/plans.ts`. **Migration required:**
  `supabase/migrations/056_pro_plan.sql`.

### Security

- **Profiles and accounts can't be edited into a higher role or plan.**
  The row-level policies allowed a signed-in user to change their own
  `account_role` / `account_id` (becoming owner, or joining another
  business) and an owner to change `plan` and trial dates from the
  browser. A trigger now blocks those columns for browser sessions.
  **Migration required:** `supabase/migrations/055_lock_privileged_columns.sql`.
- **Invited teammates verify their email.** The invite signup route that
  created pre-confirmed users for any email is removed.
- **Role checks on the server.** Viewers can no longer send messages,
  broadcasts or reactions, or edit automations and flows; WhatsApp setup
  and template changes need admin. Automations are also scoped to the
  caller's current account, so removed members lose access.
- **SSRF.** Automation webhook steps and template media links now go
  through the SSRF guard (public addresses only, redirects checked,
  timeouts, size cap). The guard also catches IPv4-mapped IPv6 forms such
  as `[::ffff:7f00:1]` and more reserved ranges.
- **Media proxy.** Customer media is no longer cacheable by shared caches,
  types that could run as a page are downloaded instead of shown, the
  access token is only sent to Meta hosts, and media IDs must be numeric.
- **Webhooks.** The block for repeated bad signatures can't be pointed at
  Meta's or Shopify's servers with a forged `X-Forwarded-For`; the
  WhatsApp verify endpoint is rate limited and only echoes numeric
  challenges.
- Smaller hardening: no `X-Powered-By` header, http(s)-only media links in
  the inbox, account checks on automation tag/assign/deal steps, strict
  API cursor parsing.

### Fixed

- `/admin` build failure: the demo requests component imported server
  code. Client-safe types moved to `src/lib/admin/demo-status.ts`.

### Added

- **Book a demo.** A public `/demo` page with a short form. Requests are
  saved to `demo_requests` (read them in the Supabase table editor) and
  emailed to `sales@repeatgrow.com` (override with `DEMO_REQUEST_EMAIL`). "Book a demo" is now the main button on
  the home page, pricing, use-case pages, blog posts and the site nav.
  **Migration required:** `supabase/migrations/054_demo_requests.sql`.
- **Demo requests in /admin.** A "Demo requests" section lists each request
  with a WhatsApp link and lets platform admins set its status (new,
  contacted, demo done, won, lost).
- **Comparison pages.** `/wati-alternative`, `/interakt-alternative`,
  `/aisensy-alternative` and `/wati-vs-interakt-vs-aisensy`, from the data in
  `src/lib/compare.ts`. Competitor prices were checked on 16 October 2026;
  update the data and `PRICES_CHECKED` when plans change.
- **Google Analytics.** Measurement ID `G-L56ZRQGJ67` (override with
  `NEXT_PUBLIC_GA_ID`). It loads on
  public pages only and the demo form records a `generate_lead` event.
- Search: explicit rules for AI crawlers in `robots.txt`, a refreshed
  `llms.txt`, `/demo` in the sitemap and links to the blog guides on the
  home page.

## [0.5.0] — 2026-10-16

Repeat Grow release: plans and trials, WhatsApp calling, number health,
orders and payments, forms, carousels and more. **Migrations required:**
apply `041` through `053` from `supabase/migrations/` in order (each is
also noted below).

### Added

- **Orders, payments and catalog (India).** Send orders with a payment
  request from any chat — WhatsApp Pay (Razorpay / PayU / BillDesk /
  Zaakpay via WhatsApp Manager, confirmed automatically) or your UPI ID
  — share your catalog or a product, turn catalog carts into orders, and
  update customers as orders are processed, shipped and delivered.
  **Migration required:** `supabase/migrations/053_orders_and_payments.sql`.

- **WhatsApp forms.** Build forms in Settings → WhatsApp forms and send
  them from any chat; customers fill them in inside WhatsApp. Answers
  appear in the chat, can be saved to the contact (name, email, custom
  fields) and are listed per form with a CSV download. **Migration
  required:** `supabase/migrations/052_whatsapp_forms.sql`.

- **Carousel templates.** Build Marketing templates with 2–10 swipeable
  cards — image or video, short text and up to two buttons each — in
  Settings → Templates (Template type → Carousel), and send them in
  broadcasts, the inbox and automations. **Migration required:**
  `supabase/migrations/051_carousel_templates.sql`.

- **Trial and renewal reminder emails.** Owners are emailed 2 days before
  the free trial ends, on its last day and when it ends, and 3 days
  before a paid plan's paid-until date and when it passes — with plans,
  prices and how to pay. Sent during the day in India time, once per
  stage. **Migration required:**
  `supabase/migrations/050_billing_reminders.sql`.

- **WhatsApp number health.** Settings → WhatsApp shows the number's
  quality rating, messaging limit, send status, display name and calling
  eligibility in plain words, with Check now. Checked daily; owners get
  an email and an in-app warning when quality drops or Meta limits the
  number, and /admin shows each account's health. **Migration
  required:** `supabase/migrations/049_whatsapp_number_health.sql`.

- **WhatsApp voice calls in the browser.** Customers call your WhatsApp
  number and every agent's browser rings — answer, mute and hang up
  without a phone. Call customers from the chat header (sends a call
  permission request when needed). Recent calls show in the contact
  panel. Turn it on in Settings → WhatsApp. **Migration required:**
  `supabase/migrations/048_whatsapp_calls.sql`; subscribe the `calls`
  webhook field in the Meta App Dashboard. If Meta won't enable calling
  on the number yet, the settings card keeps the switch and explains
  why (messaging limit, Cloud API-only number, webhook).

- **Download my data and delete my account** (Settings → Your data), for
  India's DPDP Act and GDPR. Everyone can download their data as JSON
  (owners and admins also get the business's data; secrets are never
  included) and request account deletion by typing their email.
  **Deletion only happens after a platform admin approves the request on
  /admin** (approve / reject with a note; the user is emailed and can
  cancel while it's pending). A teammate's deletion keeps the business's
  data; an owner's deletion deletes the business once no teammates
  remain. Privacy Policy updated. **Migrations required:**
  `supabase/migrations/046_account_deletion.sql` and
  `supabase/migrations/047_account_deletion_requests.sql`. Optional env:
  `ADMIN_ALERT_EMAIL` (who gets request emails).

- **System health and monitoring.** `GET /api/health` for uptime
  monitors (503 when the database or the cron jobs stop working), and
  `/admin/system` showing every background job's last run and error and
  recent failed WhatsApp / Shopify / Calendly webhooks. Errors from jobs
  and webhooks are tagged in Sentry. **Migration required:**
  `supabase/migrations/045_monitoring_and_indexes.sql`.
- **Pagination.** The inbox loads 50 conversations at a time ("Load older
  conversations"), message threads load the latest 50 messages ("Load
  earlier messages") and the broadcasts list pages by 25. Opening a link
  to an older conversation still works.
- **Faster queries.** New indexes for the inbox, message threads,
  contacts and broadcasts lists, and trigram indexes for contact search
  (migration 045).
- **End-to-end tests** with Playwright, run in CI.

- **Blog redesign and two new articles.** `/blog` now has a featured post
  and cards with cover images, categories, dates and reading times.
  New guides: Shopify WhatsApp order notifications and WhatsApp
  appointment reminders. Every post has a cover, table of contents, FAQ,
  related posts, a per-post social image and Article/FAQ structured data.

- **Saved replies.** Type "/" in the inbox message box to pick a saved
  reply (arrow keys + Enter); {{name}}, {{full_name}} and {{agent}} are
  filled in. Admins manage them in Settings → Saved replies.
  **Migration required:** `supabase/migrations/042_saved_replies.sql`.
- **Scheduled broadcasts.** "Schedule for later" in the broadcast
  wizard; the server sends at that time in batches (no open browser
  needed), skipping opted-out contacts and respecting the plan. Cancel
  from the broadcast page (back to a draft). **Migration required:**
  `supabase/migrations/043_scheduled_broadcasts.sql`.
- **Contact export.** Export on the Contacts page downloads a CSV of
  every contact with tags and custom fields (spreadsheet-formula safe).
- **Daily summary email** (Settings → Daily summary). Owners choose
  on/off, the hour (IST) and up to 5 recipients; morning emails cover
  yesterday, afternoon/evening ones today so far. Includes messages
  received/sent, new conversations and contacts, chats waiting,
  broadcasts, deals created/won and opt-outs; "Send a test now".
  **Migration required:** `supabase/migrations/044_daily_summary.sql`.
  Env: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`.
- **Sentry error monitoring**, off until `NEXT_PUBLIC_SENTRY_DSN` is set.

- **Admin dashboard** (`/admin`). Sign-ups today, last 7 and 30 days
  (with change vs the previous period) and a 30-day daily chart in India
  time; WhatsApp-connected, active-in-7-days, messages today and
  logged-in-today counts; paying / trial / trial-ended accounts;
  Shopify and Calendly connections; an activation funnel; breakdowns by
  plan, sign-up method, nature of business and team size; and an
  accounts table with search (business, owner, email, phone), filters
  (plan, WhatsApp, sign-up method) and sorting (newest, recently active,
  most members), showing last chat and last login per account.

- **Plans, free trial and plan limits** (Settings → Plan & billing).
  New accounts get a 7-day free trial with Growth limits; a banner shows
  the days left. When the trial (or a paid period) ends, the account is
  read-only: messages still arrive, but sending is paused everywhere
  until a plan is active. Plan limits from /pricing — contacts, monthly
  broadcasts, automations + flows, custom fields, team members — are
  enforced by database triggers, with usage meters and clear "upgrade"
  messages. No payment gateway yet: "Choose plan" opens WhatsApp/email
  to support, and platform admins activate plans (with a paid-until date
  and note) in `/admin`. Existing accounts get a one-time 14-day trial.
  **Migration required:** apply
  `supabase/migrations/041_plans_and_trials.sql`.

- **Calendly → WhatsApp booking messages** (Settings → Calendly).
  Connect with a Calendly personal access token; Repeat Grow creates the
  webhook subscription with its own signing key. Map approved templates
  to: booking confirmed, rescheduled, cancelled, no-show follow-up, and
  reminders 24 h and 1 h before the meeting (sent by the every-minute
  cron, skipped for last-minute bookings and cancelled meetings).
  Variables include the invitee's name, meeting name, date and time in
  their time zone, meeting link, host, and reschedule/cancel links.
  Phone numbers come from a "Phone number" booking question, the
  SMS-reminder number, or an outbound-call location. Includes test
  sends and a recent-activity list. Needs a paid Calendly plan.
  **Migration required:** apply
  `supabase/migrations/040_calendly_integration.sql`.
- **Shopify → WhatsApp order messages** (Settings → Shopify). Connect a
  store with one click (OAuth via Repeat Grow's Shopify app; webhooks
  are registered automatically) or with webhooks created in Shopify
  admin. Map approved templates to: order placed, COD order placed,
  shipped (with tracking), out for delivery, delivered, cancelled, and
  abandoned cart (sent by the every-minute cron after a configurable
  idle time; skips opted-out customers). Template variables are filled
  from the order (customer name, order number, total, items, tracking
  link, checkout link, …), Indian numbers without +91 are fixed, sends
  are de-duplicated across Shopify retries, and messages appear in the
  inbox. Includes test sends, a recent-activity list, and Shopify's
  mandatory privacy webhooks. **Migration required:** apply
  `supabase/migrations/039_shopify_integration.sql`. Optional env:
  `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`. A merchant installing from
  Shopify while logged out logs in or signs up (email, Google, or the
  email-confirmation link) and the connection then continues
  automatically. The Shopify app's configuration is versioned in
  `shopify/shopify.app.toml` (public distribution, not embedded,
  compliance webhooks).
- **Sign in with Google** on `/login` and `/signup` (Supabase OAuth via
  `/auth/callback`). Invite links survive the Google round-trip. Setup
  steps are in the README under "Google sign-in".
- **`/onboarding` business-details step.** Account owners missing a
  mobile number, nature of business, or team size (Google sign-ups, and
  accounts created before migration 029) are asked for them, plus a
  business name, before entering the app. Saved by
  `POST /api/account/onboarding` (owner only) into the same columns the
  signup form uses. No migration required.
- **Platform admin (`/admin`) shows more account details:** owner
  mobile, nature of business, team size, signup method (Google /
  email), and a complete / incomplete profile badge. The account page
  adds a Business details panel and a "Signed up via" column for each
  member.
- **WhatsApp usernames (BSUID).** Meta now identifies senders by a
  business-scoped user ID and hides the phone number of users who adopt
  a username. Inbound messages are matched to contacts by BSUID first,
  then phone; username-only contacts are created with an empty phone and
  shown as "@username"; inbox replies, automations, flows, the chatbot
  and reactions send to the BSUID (Meta's `recipient` field) when no
  phone is known. **Migration required:** apply
  `supabase/migrations/038_contacts_whatsapp_user_id.sql`.

### Changed

- **Security:** automated isolation tests (row-level security on every
  table, account-scoped policies, authenticated API routes),
  `npm run security:check` for a live anonymous read test (all 55
  tables protected), and new rate limits on the health check, webhooks
  (bad signatures), AI generation and form / order / catalog sends.

- Smaller page script: Sentry performance tracing is no longer bundled
  (errors are still reported).
- Better contrast on the pricing toggle, blog buttons and login links;
  bigger show-password button.
- The automations cron compares its secret in constant time, and one
  failing task no longer stops the others.
- **Owners can edit business details** (business name, mobile number,
  nature of business, team size) in Settings → Your profile.

- The admin account page's "Signup method" card is renamed "WhatsApp
  signup" (it shows how WhatsApp was connected, not how the user signed
  up).
- `/login` shows an error when `/auth/callback` fails
  (`?error=auth-callback-failed`) instead of failing silently.
- **INR is the default currency** for new accounts and deals (was USD),
  and Indian Rupee is first in the currency picker. Existing USD
  accounts are switched to INR. **Migration required:** apply
  `supabase/migrations/037_default_currency_inr.sql`.

### Fixed

- **Google sign-up users can set a password.** Settings → Login &
  security shows "Set password" (no current password) for accounts that
  signed up with Google.

- An auth `code` that lands on the homepage (Supabase falls back to the
  Site URL when a redirect isn't allow-listed) is now forwarded to
  `/auth/callback` instead of leaving the user signed out.
- Taps on template quick-reply buttons (e.g. "Stop promotions",
  "Yes, confirm") showed as "[Unsupported message type: button]" and
  didn't trigger anything. They now appear as the button text, fire
  keyword automations and the chatbot like typed text, and "Stop
  promotions" opts the contact out.

## [0.4.0] — 2026-07-01

Completes the public API (#245): **outbound event webhooks** so
automations can *react* to activity instead of polling.

### Added

- **Outbound event webhooks (`/api/v1/webhooks`).** Register an HTTPS
  endpoint (scope `webhooks:manage`) to be POSTed to when an event
  happens in your account — `message.received`, `message.status_updated`,
  or `conversation.created`. Manage endpoints with
  `GET/POST /api/v1/webhooks` and `GET/PATCH/DELETE /api/v1/webhooks/{id}`.
  Each delivery is signed with an `X-Wacrm-Signature`
  (HMAC-SHA256 over `timestamp.body`) so receivers can verify
  authenticity and reject replays; the signing secret is returned once
  at creation and stored encrypted. Delivery is best-effort — an
  endpoint that fails repeatedly is auto-disabled after a threshold of
  consecutive failures. See `docs/public-api.md`.
  **Migration required:** apply
  `supabase/migrations/028_webhook_endpoints.sql`.
  ([#245](https://github.com/ArnasDon/wacrm/issues/245))

## [0.3.0] — 2026-07-01

Multi-user accounts ship. Every wacrm install is multi-tenant on the
database side: a single user's signup creates a fresh "account", and
every row is scoped to that account rather than to the user directly.
This release also opens the user-visible **Members** surface — invite
teammates by link, manage their roles, transfer ownership — to all
users. The `'account_sharing'` beta gate that hid it during
development is removed (mirrors the Flows soft-GA in 0.2.0). Existing
self-hosted instances keep working: every existing user is backfilled
as the sole owner of their own account and sees identical data, and a
solo owner who never invites anyone sees the same single-user app they
always did.

### Added

- **Public REST API (`/api/v1`) — groundwork.** A scoped, revocable
  **API key** system so you can drive wacrm from your own scripts and
  automations. Create keys under **Settings → API keys** (admin+),
  grant only the scopes each integration needs, and authenticate with
  `Authorization: Bearer <key>`. Keys are account-scoped and stored
  hashed (plaintext shown once). This release ships the auth layer,
  scopes, per-key rate limiting, the management UI, and a
  `GET /api/v1/me` probe to verify a key. See
  `docs/public-api.md`. **Migration required:** apply
  `supabase/migrations/026_api_keys.sql`. ([#245](https://github.com/ArnasDon/wacrm/issues/245))
- **Public REST API — data endpoints.** Built on the key auth above,
  so external automations can read and drive the CRM:
  - `POST /api/v1/messages` — send a text / template / media message to
    a phone number; finds-or-creates the contact + conversation
    (`messages:send`).
  - `GET/POST /api/v1/contacts`, `GET/PATCH /api/v1/contacts/{id}` —
    list (search + tag filter), create (find-or-create by phone), read,
    and update contacts, including tags (`contacts:read` /
    `contacts:write`).
  - `GET /api/v1/conversations`, `GET /api/v1/conversations/{id}`, and
    `GET /api/v1/conversations/{id}/messages` — browse conversations and
    their message history with delivery status (`conversations:read` /
    `messages:read`).
  - `POST /api/v1/broadcasts` + `GET /api/v1/broadcasts/{id}` — launch a
    template broadcast to a recipient list and poll its progress
    (`broadcasts:send`).
  All list endpoints share one cursor-pagination contract
  (`{ data, meta: { next_cursor } }`). No migration required — the
  scopes already existed and the tables are unchanged. Outbound event
  webhooks (react to inbound messages) are the remaining roadmap item.
  See `docs/public-api.md`. ([#245](https://github.com/ArnasDon/wacrm/issues/245))

### Changed

- **Tenancy moves from per-user to per-account.** RLS on every
  domain table (contacts, conversations, messages, broadcasts,
  automations, flows, pipelines, templates, tags, …) now checks
  account membership via a new SECURITY DEFINER helper
  `is_account_member(account_id, min_role)` instead of
  `auth.uid() = user_id`. The `user_id` columns stay on every row
  for assignment / audit but no longer enforce isolation.
- **WhatsApp config is one-per-account, not one-per-user.** The
  `whatsapp_config.UNIQUE(user_id)` constraint is replaced by
  `UNIQUE(account_id)`.
- **`flow_runs` idempotency key swaps to `(account_id, contact_id)`**
  so two accounts sharing a contact phone number can each run their
  own flows independently.
- **The signup trigger (`handle_new_user`) now also creates a
  personal account** and links the new profile to it as `owner`.

### Changed

- **Flow-media storage is now account-scoped.** Migration 016
  pathed uploaded files under `auth.uid()/...`, which orphaned
  flow media when a teammate left a shared account. New uploads
  go under `account-<account_id>/...` and any account member
  with the right role can edit them. Legacy paths remain
  writable by the original uploader for backward compatibility.
- **Webhook contact lookup now pre-filters in SQL.** Previously
  pulled every contact in an account just to JS-filter to one
  row by phone — fine when account = one user, painful when
  account = team. Pre-filter by phone suffix on the database
  side; re-apply `phonesMatch` on the (typically 0-2 row)
  candidate set.

### Migration required

- `supabase/migrations/020_account_sharing_followups.sql` —
  composite partial indexes on `automations(account_id,
  trigger_type) WHERE is_active` and `flows(account_id) WHERE
  status='active'` for the engine dispatch hot path; updated
  `flow-media` storage RLS to allow account-member writes under
  the new path convention. Idempotent.

- **Role-aware UI gating across the app.** The inbox composer's
  send button + textarea, the "New broadcast / automation / flow"
  buttons, the "Add pipeline / deal" buttons, and the "Add /
  Import contact" buttons are now disabled-with-tooltip for
  viewers (and for agents on settings-class actions). Choice:
  show-but-disable rather than hide, so the UI never feels
  silently broken to a teammate looking at a feature they don't
  yet have permission for.
- **Sidebar surfaces the active account** above the user info
  whenever the account name differs from your own — i.e. once
  you've renamed the account or joined a shared one. A default
  solo account is named after you, so the strip stays hidden to
  avoid duplicating your name in the footer.
- **Members is open to all users.** The `account_sharing` beta
  flag that hid the Settings → Members tab and the sidebar
  account strip during development is gone; the multi-user
  surface is now part of the standard app. (Same soft-GA move as
  Flows in 0.2.0.)

### Fixed

- **Inbound WhatsApp messages now land in the shared inbox.** The
  webhook + automations + flows engines used to route inbound
  events by `user_id`, which after the 017 migration only matched
  the WhatsApp config owner's automations / flows — teammates'
  rules never fired. PR 8 of the multi-user series flips every
  lookup to `account_id` so any member of the account sees the
  inbound message and any teammate's automation or flow can react
  to it. Also fixes incipient NOT NULL violations on
  `automation_logs`, `automation_pending_executions`, `flow_runs`,
  and `deals` — those tables gained `account_id NOT NULL` in 017
  but the engines hadn't yet been updated to populate it.

### Added

- **Duplicate phone numbers are now prevented across contacts.** A
  phone number can no longer become more than one contact in the same
  account. Adding a contact whose number already exists is blocked
  with a link to the existing record (and a softer warning for
  near-matches that share their last 8 digits); CSV import de-dupes
  within the file and against existing contacts, reporting
  "X imported, Y duplicates skipped". The rule is enforced by a
  database unique index on the normalized number, so the WhatsApp
  webhook, the form, import, and any future path all agree. Existing
  duplicates are merged into the oldest contact on upgrade (their
  conversations, deals, notes, and tags are re-pointed, nothing is
  lost). Closes #212.
- **Configurable default deal currency.** Each account can now pick
  its default currency under **Settings → Deals** (admin+); the app
  previously hardcoded USD throughout. New deals default to it, and
  pipeline-stage totals, the dashboard "Open Deals Value" card, the
  pipeline-value donut, and automation-created deals all use it.
  Existing deals keep the currency they were saved with — totals are
  shown in the account default with no exchange-rate conversion (one
  currency per account). Full guide:
  [Default currency](https://wacrm.tech/docs/settings#deals).
- **Members tab in Settings.** The user-facing surface for the
  multi-user APIs below, available to everyone (no beta flag). From
  Settings → **Members** an admin or owner can: see who's on the
  account with their role and join date, invite teammates by
  generating a one-time share link (pick the role + optional
  expiry), revoke pending invites, change a member's role, remove a
  member, and — as owner — transfer ownership. Recipients accept via
  a public `/join/[token]` page. Full guide:
  [Members docs](https://wacrm.tech/docs/members).
- **Account & member management API** — server-side endpoints
  backing the Members tab. All routes are role-gated and
  return Supabase-RLS-scoped data.
  - `GET /api/account` — caller's account + role. Any member.
  - `PATCH /api/account` — rename the account. Admin+.
  - `GET /api/account/members` — list members. Email visible to
    admin+ only; agents/viewers see name + avatar + role +
    joined date.
  - `PATCH /api/account/members/[userId]` — change a member's
    role. Admin+. Owner promotion/demotion goes through the
    transfer endpoint instead.
  - `DELETE /api/account/members/[userId]` — remove a member.
    Admin+. The removed user keeps their login and is moved to a
    freshly-created personal account (mirror of the signup flow).
  - `POST /api/account/transfer-ownership` — owner only. Atomic
    swap with the named member.
- **Invitation API + redeem flow** — the no-email, link-only
  invite path that powers the Members tab's "Invite member" button
  and the `/join/[token]` accept page.
  - `GET /api/account/invitations` — list outstanding (admin+).
  - `POST /api/account/invitations` — create an invite, returns
    the plaintext token + share URL **exactly once** (we store
    only the SHA-256 hash on the row). Body
    `{ role, expiresInDays?, label? }`. Admin+.
  - `DELETE /api/account/invitations/[id]` — revoke (admin+).
  - `GET /api/invitations/[token]/peek` — public, per-IP
    rate-limited. Returns `{ ok, account_name, role, expires_at }`
    or `{ ok: false, reason }` so the join page can render
    "You're being invited to <Account> as <Role>".
  - `POST /api/invitations/[token]/redeem` — authenticated.
    Atomically moves the caller's profile to the inviter's
    account and cleans up the orphan personal account. Refuses
    with 409 if the caller's current account already contains
    domain data (no silent data loss).

### Migration required

Apply against your Supabase project before deploying this version:

- `supabase/migrations/017_account_sharing.sql` — introduces the
  `accounts` and `account_invitations` tables plus an
  `account_role_enum` type; adds `account_id` to every
  user-scoped table and backfills it; rewrites every RLS policy;
  replaces the new-user trigger. Idempotent. **No data loss** —
  every existing user is mapped to a freshly-created account
  with role `owner` and every existing row of theirs is linked
  to that account.
- `supabase/migrations/018_account_member_rpcs.sql` — adds three
  `SECURITY DEFINER` RPCs (`set_member_role`,
  `remove_account_member`, `transfer_account_ownership`) that
  back the member-management API. They self-check the caller's
  role and raise SQLSTATE `42501` / `22023` on forbidden / bad
  input so the API layer can map cleanly to 403 / 400.
  Idempotent.
- `supabase/migrations/019_invitation_rpcs.sql` — adds two
  `SECURITY DEFINER` RPCs: `peek_invitation` (anonymous read by
  token hash, returns a fixed-shape JSON envelope) and
  `redeem_invitation` (authenticated atomic move + orphan
  cleanup, with a domain-data safety check). Both bypass the
  RLS that would otherwise block their reads/writes. Idempotent.
- `supabase/migrations/021_account_default_currency.sql` — adds
  `accounts.default_currency` (`TEXT NOT NULL DEFAULT 'USD'`, with a
  3-letter-code `CHECK`) backing the configurable default currency.
  Idempotent; existing accounts backfill to `USD`. **Apply before
  deploying** — the app now reads this column when loading the
  account, so an un-migrated database breaks account loading.
- `supabase/migrations/022_contact_phone_dedup.sql` — adds the
  generated `contacts.phone_normalized` column, **merges existing
  duplicate contacts into the oldest** (re-pointing conversations,
  deals, notes, tags, custom values, and broadcast recipients — no
  data loss), then adds a `UNIQUE (account_id, phone_normalized)`
  index. Idempotent. **Apply before deploying** — CSV import reads
  `phone_normalized`, and the index is what enforces de-duplication
  for every write path. The one-shot merge runs inside the migration.

## [0.2.2] — 2026-05-29

Flow nodes can now send media. Closes the most-requested gap from user
feedback after the v0.2.0 Flows launch — flows were text-only and
couldn't deliver an invoice, receipt, product photo, or short demo
video mid-conversation.

### Added

- **`send_media` flow node.** Send an image (PNG / JPEG / WebP), video
  (MP4 / 3GP), or document (PDF, Word, Excel, PowerPoint, TXT) to the
  customer from any point in a flow. Pick a file in the builder, it
  uploads to the new `flow-media` Supabase Storage bucket, and Meta
  fetches the public URL at send time. Optional caption (1024 char cap,
  supports `{{vars.X}}` interpolation); documents also take an optional
  filename shown in the recipient's chat. Auto-advances after send —
  same suspend semantics as `send_message`.
  ([#156](https://github.com/ArnasDon/wacrm/pull/156))

### Migration required

Apply against your Supabase project before deploying this version:

- `supabase/migrations/016_flow_media.sql` — does two things:
  1. Adds `'send_media'` to the `flow_nodes.node_type` CHECK
     constraint. Without this the `send_media` node fails to save with
     a constraint violation.
  2. Creates the public `flow-media` Supabase Storage bucket (16 MB
     file-size cap, image / video / document MIME allowlist) plus
     per-user RLS policies (path prefix = `auth.uid()`). Without this
     the builder's file picker fails on upload. Same shape as the
     `avatars` bucket from migration 008 — the bucket is **public** so
     Meta can fetch the URL without credentials.

The migration is idempotent and safe to re-run.

## [0.2.1] — 2026-05-26

Bug-fix release. Plugs a silent inbound-message drop that triggered
when two users on the same instance saved the same WhatsApp
`phone_number_id`.

### Fixed

- **Inbound WhatsApp messages no longer silently disappear** when two
  users have claimed the same `phone_number_id`. Previously the
  webhook used `.single()` to look up the owning config, which errors
  `PGRST116` for both 0 rows *and* ≥2 rows — the second user's save
  put the DB into the ≥2-row state and every inbound message was
  dropped while the log misleadingly reported *"No config found for
  phone_number_id"*. Three layers of fix: `POST /api/whatsapp/config`
  now returns **409** when another user has already claimed the
  number, the webhook lookup distinguishes 0 rows from ≥2 rows and
  logs the conflicting `user_id`s, and a new DB constraint
  (`UNIQUE(phone_number_id)`) prevents the bad state at the storage
  layer. Reported in
  [#136](https://github.com/ArnasDon/wacrm/issues/136), fixed in
  [#143](https://github.com/ArnasDon/wacrm/pull/143).

### Migration required

Apply against your Supabase project before deploying this version:

- `supabase/migrations/013_whatsapp_config_phone_number_id_unique.sql`
  — adds `UNIQUE(phone_number_id)` to `whatsapp_config`. **Fails
  loudly with a copy-pasteable resolution hint** if duplicate rows
  already exist; auto-deduping would destroy encrypted tokens, so
  the operator picks which row keeps the number. To check first:

  ```sql
  SELECT phone_number_id, array_agg(user_id) AS owners, count(*) AS n
  FROM whatsapp_config
  GROUP BY phone_number_id
  HAVING count(*) > 1;
  ```

  If that returns rows, `DELETE` the duplicate row(s) you want to
  drop, then re-run the migration.

### Note on multi-user setups

wacrm is intentionally **single-tenant per WhatsApp number**. RLS on
`conversations`/`messages` is `auth.uid() = user_id`, so a second
user physically cannot read messages routed to a different owner —
two users sharing one number was never supported. If you need
multiple humans handling the same inbox, run them under one shared
account.

## [0.2.0] — 2026-05-22

The **Flows** release. Adds a no-code, branching, button-driven WhatsApp
conversation engine that runs alongside Automations. Also ships a
5-theme color picker in Settings and opens Flows to all users.

### Added

#### Flows — branching chatbot conversations

- **Module + schema.** New `flows`, `flow_nodes`, `flow_runs`,
  `flow_run_events` tables with partial unique indexes that enforce
  one active run per contact. Widened `messages.content_type` CHECK
  to accept `'interactive'`; added `interactive_reply_id` column so
  the inbox can render button/list taps.
  ([#112](https://github.com/ArnasDon/wacrm/pull/112))
- **Runner engine.** `dispatchInboundToFlows` parses every inbound
  webhook, decides whether the message is a reply on an active run
  or a fresh trigger, advances the state machine, and reports back
  to the webhook so consumed messages don't also fire automations.
  Idempotent on Meta's `message_id`.
  ([#114](https://github.com/ArnasDon/wacrm/pull/114))
- **No-code builder UI** at `/flows`. Linear-list editor with
  per-node config forms, live validator, draft/active/archived
  status, and a 5-route REST API (`GET/POST /api/flows`,
  `GET/PUT/DELETE /api/flows/[id]`, `POST /api/flows/[id]/activate`,
  `GET /api/flows/[id]/runs`, `GET /api/flows/templates`).
  ([#115](https://github.com/ArnasDon/wacrm/pull/115))
- **Templates + v1.5 node types.** Three starter templates
  (Welcome menu, FAQ bot, Lead capture) cloneable from the New-flow
  dialog. Three new node types: `collect_input` (capture customer
  text into a variable), `condition` (branch on var / tag / contact
  field), `set_tag` (add or remove a tag). `{{vars.X}}` interpolation
  in send_message + collect_input prompts. Per-flow run-history
  viewer at `/flows/[id]/runs`.
  ([#117](https://github.com/ArnasDon/wacrm/pull/117))
- **Stale-run sweep cron** at `GET /api/flows/cron` — marks runs
  past their configured timeout (default 24h) as `timed_out` so
  abandoned conversations free up the contact for new triggers.
  Reuses `AUTOMATION_CRON_SECRET`.
  ([#114](https://github.com/ArnasDon/wacrm/pull/114))

#### Color themes

- **5 color themes** (Violet default, Emerald, Cobalt, Amber, Rose)
  selectable from a new **Appearance** tab in Settings. CSS variables
  scoped under `html[data-theme="..."]`, applied at runtime via
  `dataset.theme`, persisted to `localStorage`. Inline boot script in
  `layout.tsx` replays the choice before first paint so there's no
  flash of the default.
  ([#132](https://github.com/ArnasDon/wacrm/pull/132))
- **Theme tokenization sweep** — every previously hard-coded
  `violet-*` Tailwind class replaced with `primary` tokens across
  ~49 files. Picking a non-violet theme now themes the whole app,
  not just the chrome.
  ([#133](https://github.com/ArnasDon/wacrm/pull/133))

### Changed

#### Flows — soft-GA

- **Flows is now available to every authenticated user.** The
  per-account beta gate is gone; the sidebar entry + page header
  carry a small "Beta" chip as the only remaining signal.
  ([#134](https://github.com/ArnasDon/wacrm/pull/134))
- **Editor UX**:
  - Internal `node_key` + per-button/row `reply_id` identifiers
    hidden behind a per-node "Show advanced" disclosure.
    ([#118](https://github.com/ArnasDon/wacrm/pull/118))
  - `send_list` nodes can have multiple sections.
    ([#119](https://github.com/ArnasDon/wacrm/pull/119))
  - Collapsed node cards show a 1-line content preview per node
    type (text excerpt, button titles, condition summary, etc.).
    ([#120](https://github.com/ArnasDon/wacrm/pull/120))
  - Validation issues are clickable: jump to + flash the offending
    node.
    ([#121](https://github.com/ArnasDon/wacrm/pull/121))
  - Unsaved-changes "● Edited" indicator + `beforeunload` reload
    guard.
    ([#122](https://github.com/ArnasDon/wacrm/pull/122))
  - New-flow dialog actually widens to fit the 3 template cards
    (was capped at 384px by a baked-in `sm:max-w-sm` from shadcn).
    ([#129](https://github.com/ArnasDon/wacrm/pull/129),
    [#131](https://github.com/ArnasDon/wacrm/pull/131))
  - Validation panel pinned to the viewport bottom so
    activate-readiness follows the user as they scroll through nodes.
    ([#130](https://github.com/ArnasDon/wacrm/pull/130))

#### Engine reliability

- **Atomic `execution_count` increment** via SECURITY DEFINER RPC —
  prevents lost counts when two webhooks start runs concurrently.
  Mirrors the automations engine pattern.
  ([#124](https://github.com/ArnasDon/wacrm/pull/124))
- **Preload all flow_nodes once per dispatch** — one SELECT per
  inbound instead of one per advance-loop iteration. A 5-node
  auto-advance chain now costs 1 round trip, not 5.
  ([#125](https://github.com/ArnasDon/wacrm/pull/125))
- **Wasted re-read dropped** after reprompt reset; `loadActiveRun`
  switched to defensive `.limit(1)` so a migration glitch producing
  duplicates can't crash dispatch.
  ([#126](https://github.com/ArnasDon/wacrm/pull/126))

### Security

- **PII redacted from `reply_received` event payload** — customer
  text is no longer persisted to `flow_run_events.payload`; only
  the length is. A `collect_input` prompt asking "what's your card
  number?" used to leave the PAN sitting in the events table.
  ([#123](https://github.com/ArnasDon/wacrm/pull/123))
- **Constant-time cron-secret compare** on `/api/flows/cron`
  (`crypto.timingSafeEqual`) to close a theoretical
  timing-side-channel on the `x-cron-secret` header check.
  ([#127](https://github.com/ArnasDon/wacrm/pull/127))

### Fixed

- **`/flows` no longer spuriously redirects to `/dashboard`** when
  navigating in. Root cause: `useAuth` flipped `loading: false`
  before the profile fetch resolved. `use-auth` now exposes a
  separate `profileLoading` boolean.
  ([#128](https://github.com/ArnasDon/wacrm/pull/128))

### Migration required

Apply, in order, against your Supabase project:

1. `supabase/migrations/010_flows.sql` — Flows core tables, indexes,
   RLS policies, and the `messages` schema widening.
2. `supabase/migrations/011_profile_beta_features.sql` — adds the
   `profiles.beta_features` column. Surviving for future betas;
   Flows no longer reads it.
3. `supabase/migrations/012_flows_increment_counter.sql` — atomic
   counter RPC. Without this the engine still runs but
   `flows.execution_count` is racy.

Each migration is idempotent — safe to re-run if you're not sure
whether you applied a previous one.

### Removed

- **`src/lib/flows/feature-flag.ts`** + its tests. Flows is open to
  all users; the `profiles.beta_features` column itself survives
  for future beta gates.
  ([#134](https://github.com/ArnasDon/wacrm/pull/134))

---

## [0.1.1] — 2026-05-19

### Added

- Chat actions in the inbox: emoji reactions, reply-with-quote, and
  copy-text on individual messages. Hover on desktop, long-press on
  touch. Outbound reactions and replies forward to WhatsApp via the
  Cloud API; inbound reactions and swipe-replies from customers
  arrive through the webhook and appear in real time.

### Migration required

- Apply `supabase/migrations/009_message_actions.sql` to your
  Supabase project. It adds `messages.reply_to_message_id` and the
  new `message_reactions` table (with RLS and realtime). The
  migration is idempotent — safe to re-run.

### Changed

- The webhook no longer stores inbound customer reactions as fake
  text messages. They are written to `message_reactions` instead,
  so any custom queries that counted reactions as messages will
  need updating.

---

## [0.1.0]

Initial template release. Core CRM: inbox, contacts, pipelines,
broadcasts, automations (with a Wait-step cron drain), WhatsApp
Cloud API integration, Supabase auth + RLS.
