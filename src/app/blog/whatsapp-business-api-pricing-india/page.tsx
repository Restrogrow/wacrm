import type { Metadata } from 'next';
import Link from 'next/link';

import { getPost } from '@/lib/blog';
import { BlogDemoCta, BlogPostLayout, type FaqItem, type TocItem } from '@/components/blog/post-layout';

const POST = getPost('whatsapp-business-api-pricing-india');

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
  { id: 'who-charges-what', label: 'Who actually charges you: Meta vs. your BSP' },
  { id: 'conversation-categories', label: 'The message categories that set the price' },
  { id: 'per-message-shift', label: 'The move to per-message pricing' },
  { id: 'free-tier', label: 'What is actually still free' },
  { id: 'bsp-fees', label: 'The other half of the bill: your BSP/platform fee' },
  { id: 'real-example', label: 'A worked example' },
  { id: 'how-to-control-cost', label: 'How to actually control your WhatsApp bill' },
];

const FAQ: FaqItem[] = [
  {
    question: 'Is WhatsApp Business API free in India?',
    answer:
      'No, not since 1 October 2026. Marketing, Utility, and Authentication messages are charged per message by Meta, and since October 2026 that now includes your replies and utility sends inside an open customer conversation too. Only messages the customer sends you stay free on Meta’s side — and your BSP or CRM platform charges its own separate fee on top for the tools and infrastructure.',
  },
  {
    question: 'Who sets the price — Meta or my CRM provider?',
    answer:
      'Both, separately. Meta sets and bills the per-message rate directly to whoever holds the WhatsApp Business Account, regardless of which platform you use. Your BSP/CRM then charges its own, separate subscription or usage fee for the software layer — templates, automation, inbox, reporting — on top of Meta’s charge.',
  },
  {
    question: 'Why did my WhatsApp costs change recently?',
    answer:
      'Meta moved from per-24-hour-conversation billing to per-message billing in July 2025, then went further on 1 October 2026 by also charging for replies and utility messages sent inside an already-open conversation, which used to be free. If your team or chatbot answers a lot of chats, that second change is the one that shows up on your bill.',
  },
  {
    question: 'Does replying to a customer’s message cost anything?',
    answer:
      'Since 1 October 2026, yes — a reply inside an open conversation is now billed at the utility rate for the customer’s country, same as before, except it used to be free. The one thing that stays free is the message the customer sent you in the first place.',
  },
  {
    question: 'What is the cheapest way to run WhatsApp for a small business in India?',
    answer:
      'Keep Marketing sends targeted rather than broadcasting to your entire list every time, lean on Utility-category messages (order updates, confirmations) which are typically cheaper than Marketing, and pick a BSP/CRM fee structure that matches your actual send volume rather than a flat high-tier plan built for much bigger lists.',
  },
];

export default function WhatsAppPricingIndiaPost() {
  return (
    <BlogPostLayout post={POST} toc={TOC} faq={FAQ}>
      <p>
        Every WhatsApp Business API pricing question in India eventually runs into the same
        confusion: there isn&apos;t one price. There are two separate bills, from two separate
        companies, calculated two separate ways &mdash; and on 1 October 2026, the first of those
        bills changed in a way that caught a lot of businesses off guard. Here&apos;s what actually
        determines what you pay.
      </p>

      <h2 id="who-charges-what">Who actually charges you: Meta vs. your BSP</h2>
      <p>
        The first bill is from Meta, and it&apos;s for the messages themselves &mdash; this charge
        applies no matter which software you use to send them, because Meta owns WhatsApp and bills
        whoever holds the WhatsApp Business Account directly.
      </p>
      <p>
        The second bill is from your BSP (Business Solution Provider) or CRM platform &mdash; the
        software you actually log into to build templates, manage your inbox, run automations, and
        see reports. This fee has nothing to do with Meta&apos;s pricing; it&apos;s what you pay the
        platform for the tools layered on top of the raw WhatsApp connection.
      </p>
      <p>
        Comparing &ldquo;WhatsApp pricing&rdquo; between two providers without separating these two
        numbers is comparing different things entirely.
      </p>

      <h2 id="conversation-categories">The message categories that set the price</h2>
      <p>Meta prices messages by category, not by content length or business size:</p>
      <ul>
        <li>
          <strong>Marketing</strong> &mdash; promotions, offers, re-engagement, abandoned-cart
          reminders. The most expensive category, and the one most businesses send the most of.
        </li>
        <li>
          <strong>Utility</strong> &mdash; order confirmations, shipping updates, appointment
          reminders. Tied to a specific transaction, and priced lower than Marketing.
        </li>
        <li>
          <strong>Authentication</strong> &mdash; OTPs and login codes. Priced at the same rate as
          Utility in most countries, including India.
        </li>
        <li>
          <strong>Service</strong> &mdash; your replies, and any utility template sent, inside a
          conversation the customer started. Billed at the Utility rate since 1 October 2026 &mdash;
          see below.
        </li>
      </ul>

      <h2 id="per-message-shift">The move to per-message pricing</h2>
      <p>
        Meta billed in 24-hour conversation windows until July 2025: once you paid to open a Marketing
        or Utility conversation, every message inside that window was covered by the one charge. Since
        July 2025, Meta bills per individual message instead, by category and by the customer&apos;s
        country &mdash; not per window.
      </p>
      <p>
        Then, on 1 October 2026, Meta went further: two kinds of message that were still free inside
        an open 24-hour service window &mdash; your team&apos;s or chatbot&apos;s ordinary replies, and
        any Utility template sent while that window was open &mdash; became billed too, at the Utility
        rate for the customer&apos;s country. For a support-heavy business, this is the change that
        actually shows up on the bill, more than the 2025 per-message shift did.
      </p>

      <h2 id="free-tier">What is actually still free</h2>
      <p>
        The one thing Meta doesn&apos;t charge for is the message the customer sends <em>you</em>.
        Replying to it, from 1 October 2026, is billed &mdash; it no longer matters that the
        conversation was customer-initiated. Some providers mention a monthly allowance of free
        service messages per business phone number; others say there isn&apos;t one. Rates and
        allowances are set per account on{' '}
        <a href="https://developers.facebook.com/docs/whatsapp/pricing" rel="noopener">
          Meta&apos;s own WhatsApp pricing page
        </a>
        , so check that rather than relying on a number from any blog post, including this one.
      </p>
      <p>
        An AI chatbot or team that answers inbound questions promptly is still worth it even though
        the reply itself is no longer free &mdash; the Utility rate it&apos;s billed at is far below
        the Marketing rate, and a fast, helpful reply to someone already talking to you is the
        highest-value message you can send either way.
      </p>

      <BlogDemoCta
        heading="See your actual WhatsApp cost breakdown"
        text="Repeat Grow shows Marketing, Utility, Authentication, and Service sends separately in reporting, so you can see exactly which category is driving your Meta bill — not just a total. Book a free demo to see it on your own account."
      />

      <h2 id="bsp-fees">The other half of the bill: your BSP/platform fee</h2>
      <p>
        This is the part that varies the most between providers, because it has nothing to do with
        Meta and everything to do with what the platform is actually giving you &mdash; inbox seats,
        AI chatbot usage, Shopify/CRM integrations, broadcast tooling, reporting. Some platforms charge
        a flat monthly fee regardless of volume; others scale with contacts or messages sent. Neither
        is inherently cheaper &mdash; it depends on whether your actual usage looks like the plan it was
        designed for.
      </p>

      <h2 id="real-example">A worked example</h2>
      <p>
        A store sends one abandoned-cart Marketing reminder and one Utility order-confirmation to a
        customer, who then asks two questions in reply. The Marketing reminder is billed at the
        Marketing rate; the Utility confirmation and the customer&apos;s own inbound questions cost
        nothing. The two replies answering those questions, though, are now billed too &mdash; at the
        Utility rate, since they&apos;re sent after 1 October 2026. On top of all four messages sits
        whatever flat or usage-based fee the CRM platform itself charges for running the whole setup,
        independent of how many messages were sent.
      </p>

      <h2 id="how-to-control-cost">How to actually control your WhatsApp bill</h2>
      <ol>
        <li>Segment Marketing sends instead of broadcasting your full list every time — fewer, better-targeted messages cost less under per-message pricing than the same message blasted wide.</li>
        <li>Use Utility templates for anything tied to an actual transaction (order status, confirmations) rather than Marketing templates, since Utility is typically priced lower.</li>
        <li>Resolve chats efficiently rather than dragging out back-and-forth replies — every reply inside an open conversation is billed at the Utility rate since October 2026, so fewer, clearer replies cost less than a long thread of short ones.</li>
        <li>Match your BSP/CRM plan tier to your real send volume, not to headroom you don&apos;t currently need.</li>
      </ol>
      <p>
        For the specific rate changes Meta rolled out and when, see{' '}
        <Link href="/blog/whatsapp-service-message-pricing-2026">
          our breakdown of the 2026 WhatsApp service message pricing changes
        </Link>
        .
      </p>
    </BlogPostLayout>
  );
}
