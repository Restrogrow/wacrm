import type { Metadata } from 'next';
import Link from 'next/link';

import { getPost } from '@/lib/blog';
import { BlogDemoCta, BlogPostLayout, type FaqItem, type TocItem } from '@/components/blog/post-layout';

const POST = getPost('cod-order-confirmation-whatsapp-rto');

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
  { id: 'rto-problem', label: 'Why COD RTO is a confirmation problem, not a delivery problem' },
  { id: 'what-confirmation-does', label: 'What a WhatsApp confirmation message actually fixes' },
  { id: 'confirm-cancel', label: 'Confirm and Cancel, not just a reminder' },
  { id: 'balance-due', label: 'Collecting a partial payment up front to cut RTO further' },
  { id: 'setup', label: 'How to set this up on your store' },
  { id: 'checklist', label: 'How to tell it is working' },
];

const FAQ: FaqItem[] = [
  {
    question: 'Does a WhatsApp confirmation actually reduce RTO, or just reduce complaints?',
    answer:
      'Both, but the RTO reduction is the real win. A large share of COD returns trace back to orders the customer didn’t fully intend to keep — a misclick, a change of mind, an order placed to "just see the price with delivery." A confirmation step catches these before the order ships, not after it bounces back.',
  },
  {
    question: 'What happens when a customer taps Cancel?',
    answer:
      'The order is marked cancelled in your system before it ever reaches packing or dispatch, so you save the outbound shipping cost, the return shipping cost, and the restocking effort — all three of which you’d otherwise pay for an order that was going to come back anyway.',
  },
  {
    question: 'What if the customer never replies at all?',
    answer:
      'That’s a judgment call for your own operations — some stores treat silence after a set window as implicit confirmation and ship anyway, others hold the order and follow up by phone. Either way, you now have a clear, visible signal of who responded and who didn’t, instead of guessing.',
  },
  {
    question: 'Can I ask for a partial payment instead of just a yes/no confirmation?',
    answer:
      'Yes — the same order-confirmed event can carry a Razorpay link for a partial "booking amount" rather than just Confirm/Cancel buttons. Customers who complete even a small payment have skin in the order and are measurably less likely to refuse it at the door.',
  },
  {
    question: 'Does this need a new WhatsApp template?',
    answer:
      'You need one Utility-category template approved by Meta for the confirmation message, since it’s about an existing order rather than marketing. Utility templates are usually approved quickly and have no 24-hour messaging-window restriction tied to customer-initiated contact the way session replies do.',
  },
];

export default function CodOrderConfirmationPost() {
  return (
    <BlogPostLayout post={POST} toc={TOC} faq={FAQ}>
      <p>
        Cash-on-delivery keeps a lot of Indian e-commerce running, but it comes with a tax: orders
        that get all the way to the customer&apos;s doorstep and then get refused. Every refused COD
        order costs two shipping legs, repacking, and a return to inventory &mdash; for an order that,
        in a lot of cases, the customer never really intended to keep.
      </p>

      <h2 id="rto-problem">Why COD RTO is a confirmation problem, not a delivery problem</h2>
      <p>
        It&apos;s tempting to treat return-to-origin as a courier or delivery-experience problem, and
        sometimes it is. But a large share of COD returns are decided long before the courier shows
        up &mdash; at the moment the order was placed. A customer compares prices across three tabs and
        checks out on all three. A customer orders a size as a placeholder, meaning to change it
        later. A kid orders on a parent&apos;s phone. None of that is a delivery failure; it&apos;s an
        order that was never firmly intended, and nothing caught it until it had already shipped.
      </p>

      <h2 id="what-confirmation-does">What a WhatsApp confirmation message actually fixes</h2>
      <p>
        A short message right after checkout &mdash; &ldquo;We received your order for {'{{1}}'}, total{' '}
        {'{{2}}'}&rdquo; &mdash; does two things at once. It reaches the customer on the channel they
        actually check, within minutes of ordering, while the order is still fresh in their mind. And
        it gives them an easy way to flag &ldquo;actually, cancel that&rdquo; before your warehouse
        has spent anything on it.
      </p>

      <h2 id="confirm-cancel">Confirm and Cancel, not just a reminder</h2>
      <p>
        A message that only informs doesn&apos;t capture intent &mdash; a customer who was going to
        cancel anyway just won&apos;t reply, and you&apos;re no better off than before. Putting two
        buttons on the message, <strong>Confirm order</strong> and <strong>Cancel order</strong>,
        turns it into an actual decision point. A tap on Cancel updates the order status immediately,
        before packing even starts. A tap on Confirm gives you a genuine, timestamped signal that this
        customer still wants the order &mdash; something a silent, un-messaged order never gives you.
      </p>

      <BlogDemoCta
        heading="Already built into Repeat Grow's Shopify integration"
        text="A COD order-confirmation template with Confirm/Cancel buttons, wired straight to order status — plus an optional Razorpay balance-due link for partial upfront payment. Book a free demo to see it against your own order volume."
      />

      <h2 id="balance-due">Collecting a partial payment up front to cut RTO further</h2>
      <p>
        Confirmation alone filters out customers who had already changed their mind. It won&apos;t
        catch the harder case &mdash; someone who confirms sincerely, then refuses at the door anyway.
        For that, a small upfront payment works better than any message copy: a customer who has
        already paid even a token amount toward an order has a real reason not to walk away from it.
      </p>
      <p>
        The same order-confirmed event that sends the Confirm/Cancel message can instead (or also)
        carry a Razorpay link for a partial &ldquo;booking amount&rdquo; against the order total,
        generated fresh for that specific order. Full COD orders stay COD &mdash; this is an option to
        layer on for higher-value orders or repeat-refusal customers, not a requirement for every sale.
      </p>

      <h2 id="setup">How to set this up on your store</h2>
      <p>
        This runs on the order-placed event your Shopify-WhatsApp integration already fires for every
        new order &mdash; no separate tool to configure. You need one Meta-approved Utility template
        with the order total and a Confirm/Cancel button pair (or a payment-link button, if you&apos;re
        using the partial-payment version), and a rule that updates the order&apos;s status the moment
        either button is tapped.
      </p>

      <h2 id="checklist">How to tell it is working</h2>
      <ol>
        <li>Place a real test COD order and confirm the WhatsApp message arrives within a minute or two, with the correct order number and total.</li>
        <li>Tap Cancel on a test order and confirm its status updates immediately in your admin, before any fulfilment step runs.</li>
        <li>Tap Confirm on a test order and confirm the status reflects that, distinctly from an order nobody responded to.</li>
        <li>If you&apos;re using the balance-due version, confirm the payment link opens a real Razorpay page for the correct partial amount.</li>
      </ol>
      <p>
        If you&apos;re also losing sales to carts that get abandoned before checkout rather than
        orders placed and then returned, see{' '}
        <Link href="/blog/whatsapp-abandoned-cart-recovery">
          our guide to abandoned cart recovery on WhatsApp
        </Link>
        {' '}&mdash; a different stage of the same funnel.
      </p>
    </BlogPostLayout>
  );
}
