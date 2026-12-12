import type { Metadata } from 'next';
import Link from 'next/link';

import { getPost } from '@/lib/blog';
import { BlogDemoCta, BlogPostLayout, type FaqItem, type TocItem } from '@/components/blog/post-layout';

const POST = getPost('whatsapp-abandoned-cart-recovery');

export const metadata: Metadata = {
  title: POST.seoTitle ? { absolute: POST.seoTitle } : POST.title,
  description: POST.description,
  keywords: POST.keywords,
  alternates: { canonical: `/blog/${POST.slug}` },
  openGraph: {
    type: 'article',
    url: `/blog/${POST.slug}`,
    title: `${POST.title} | Repeat Grow`,
    description: POST.description,
    publishedTime: POST.datePublished,
    section: POST.category,
    tags: POST.keywords,
  },
  twitter: { card: 'summary_large_image', title: POST.title, description: POST.description },
  robots: { index: true, follow: true },
};

const TOC: TocItem[] = [
  { id: 'why-links-fail', label: 'Why a plain recovery link underperforms' },
  { id: 'what-changes', label: 'What changes when the chat itself can take payment' },
  { id: 'stock-check', label: "Checking stock before you remind anyone" },
  { id: 'setup', label: 'How this is set up (Shopify event, not a new tool)' },
  { id: 'what-to-say', label: 'What the reminder message should actually say' },
  { id: 'checklist', label: 'How to tell it is working' },
];

const FAQ: FaqItem[] = [
  {
    question: 'Does this replace Shopify’s own abandoned-checkout emails?',
    answer:
      'It sits alongside them, not instead of them. WhatsApp open rates for a message that lands in the same place as a conversation with a friend are typically far higher than an email in a crowded inbox — so treat WhatsApp as the first, fast nudge and keep email as a backup for contacts you don’t have a number for.',
  },
  {
    question: 'Is a payment link inside WhatsApp actually safe for the customer?',
    answer:
      'Yes — the link is a real Razorpay payment page (hosted on Razorpay’s own domain, not inside the chat itself), so the customer still gets Razorpay’s standard checkout, receipt and refund protections. WhatsApp is only the delivery channel for the link.',
  },
  {
    question: 'What happens to the order in Shopify if they pay through the WhatsApp link?',
    answer:
      'The payment itself happens outside Shopify’s own checkout, so it won’t auto-create a Shopify order the way a completed Shopify checkout does. The merchant still needs to create or fulfil the order in Shopify once payment is confirmed — this is a collection tool, not a checkout replacement.',
  },
  {
    question: 'Will this message go out to someone who already completed their purchase?',
    answer:
      'No — a cart is only ever chased while it’s still genuinely open. The moment Shopify reports the order as placed (through its own checkout or otherwise), the reminder sequence for that cart is cancelled, so a customer who already paid never gets a "you left something behind" message.',
  },
  {
    question: 'Does this need a Marketing-approved WhatsApp template?',
    answer:
      'Yes — an abandoned-cart reminder is a Marketing-category message under Meta’s rules, since it’s unprompted outreach rather than a reply to an open conversation. It needs Meta template approval like any other marketing send, and customers who’ve opted out of marketing messages are skipped automatically.',
  },
];

export default function AbandonedCartRecoveryPost() {
  return (
    <BlogPostLayout post={POST} toc={TOC} faq={FAQ}>
      <p>
        The standard abandoned-cart WhatsApp message is a one-line reminder with a link back to
        Shopify&apos;s own checkout page. It works, but it asks the customer to leave the conversation
        they&apos;re already in, load a separate page, and re-enter a flow they walked away from once
        already. Every one of those steps is a place to lose them again.
      </p>

      <h2 id="why-links-fail">Why a plain recovery link underperforms</h2>
      <p>
        A cart gets abandoned for all sorts of reasons &mdash; a distraction, a second thought about
        price, a slow page, a customer who was just browsing on their lunch break. Whatever the
        reason, by the time the reminder arrives, re-opening a full checkout page is friction the
        customer has to actively choose to push through. On mobile, where most of this traffic
        happens, that often means a page reload, a login or guest-checkout decision, and re-entering
        details the customer already typed once.
      </p>
      <p>
        None of that is necessary if the one thing standing between the reminder and the sale &mdash;
        payment &mdash; can happen without ever leaving WhatsApp.
      </p>

      <h2 id="what-changes">What changes when the chat itself can take payment</h2>
      <p>
        Instead of a reminder that just points at Shopify&apos;s checkout, the message can carry a real
        Razorpay payment link for the exact cart total, generated at the moment the message is about
        to send. The customer taps it, pays, and the sale is collected &mdash; no second page to load,
        no checkout form to re-fill, no account to create.
      </p>
      <p>
        This matters most for mobile shoppers on a patchy connection, and for the segment of
        customers who were happy to buy but specifically didn&apos;t want to go through Shopify&apos;s
        checkout flow a second time. It won&apos;t recover every abandoned cart &mdash; nothing does &mdash;
        but it removes a step that costs some real share of the recoverable ones.
      </p>

      <h2 id="stock-check">Checking stock before you remind anyone</h2>
      <p>
        An abandoned-cart sequence often runs in multiple steps &mdash; a nudge at 30 minutes, another
        at a few hours, a last one the next day. Stock can change in that window. Chasing a cart
        whose only item sold out in the meantime isn&apos;t just wasted effort, it&apos;s a bad experience:
        the customer taps &ldquo;pay now&rdquo; for something that&apos;s gone.
      </p>
      <p>
        So before a step like this sends, it&apos;s worth a live check against the store&apos;s actual stock
        &mdash; not whatever the stock looked like when the cart was first abandoned, hours or a day
        earlier. If every item in the cart is confirmed sold out at send time, the right move is to
        skip the message rather than send a reminder for something nobody can buy.
      </p>

      <BlogDemoCta
        heading="This is already built into Repeat Grow"
        text="Map your abandoned-cart template's button to a payment link, and Repeat Grow generates a real Razorpay link for the cart total at send time — with a live stock check first. Book a free demo to see it on your own Shopify store."
      />

      <h2 id="setup">How this is set up (Shopify event, not a new tool)</h2>
      <p>
        This isn&apos;t a separate automation builder to learn &mdash; it runs on the same
        &ldquo;abandoned checkout&rdquo; event every Shopify-connected WhatsApp setup already has,
        triggered the moment a cart has been idle past whatever delay you set (30 minutes is a common
        first step). The only change is what the template&apos;s button points at: instead of a fixed
        link, it&apos;s mapped to a payment-link variable that gets filled in fresh, right before each
        send, with that cart&apos;s current total.
      </p>

      <h2 id="what-to-say">What the reminder message should actually say</h2>
      <p>
        Keep it specific, not generic. &ldquo;You left something in your cart&rdquo; is weaker than
        naming the actual items and the total &mdash; it reminds the customer exactly what they were
        about to buy, which does more of the persuading than the message copy itself. A short, clear
        line plus the pay-now button usually outperforms a longer pitch:
      </p>
      <p>
        <em>
          &ldquo;Hi {'{{1}}'}, your cart is still waiting &mdash; {'{{2}}'}. Tap below to complete your
          order.&rdquo;
        </em>
      </p>

      <h2 id="checklist">How to tell it is working</h2>
      <ol>
        <li>Abandon a real test cart yourself, and confirm the reminder arrives with the correct items and total.</li>
        <li>
          Tap the payment link and confirm it opens a real, working Razorpay checkout for the right
          amount &mdash; not a dead or expired link.
        </li>
        <li>
          Mark one test item as out of stock in your catalogue, abandon a cart containing only that
          item, and confirm the step is skipped rather than sent.
        </li>
        <li>
          Complete a cart through Shopify&apos;s normal checkout before the reminder fires, and confirm
          the reminder for that cart is cancelled, not sent to someone who already paid.
        </li>
      </ol>
      <p>
        If you&apos;re also chasing cash-on-delivery RTO specifically, see{' '}
        <Link href="/blog/cod-order-confirmation-whatsapp-rto">
          our guide to COD order confirmation on WhatsApp
        </Link>
        , which solves a related but different problem: orders that were placed, not abandoned, but
        never actually confirmed.
      </p>
    </BlogPostLayout>
  );
}
