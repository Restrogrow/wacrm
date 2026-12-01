import type { Metadata } from 'next';
import Link from 'next/link';

import { getPost } from '@/lib/blog';
import { BlogDemoCta, BlogPostLayout, type FaqItem, type TocItem } from '@/components/blog/post-layout';

const POST = getPost('click-to-whatsapp-ads-lead-tracking');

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
  { id: 'the-problem', label: 'Why phone-number matching misses most sales' },
  { id: 'ctwa-clid', label: 'The piece that actually solves it: ctwa_clid' },
  { id: 'capi', label: "Sending it back to Meta: Conversions API for Business Messaging" },
  { id: 'what-triggers', label: 'What should count as a "sale"' },
  { id: 'setup', label: 'What you need in Events Manager' },
  { id: 'checklist', label: 'How to tell it is actually working' },
];

const FAQ: FaqItem[] = [
  {
    question: 'Why can’t I just upload my sales as a CSV with phone numbers to Meta?',
    answer:
      'You can, and some businesses do — but phone numbers in your order system rarely match exactly what Meta has on file (country code formatting, a second number used to actually message you, typos at checkout). In practice this method catches a small fraction of real conversions, which makes your ads look far less profitable than they are.',
  },
  {
    question: 'What is ctwa_clid?',
    answer:
      'It is a unique click identifier Meta attaches to the very first message a customer sends after tapping a Click-to-WhatsApp ad, delivered in the referral object on your WhatsApp webhook. Capture it once, on that first message, and you have a reliable link between the ad click and the conversation — no phone-number guessing involved.',
  },
  {
    question: 'Do I need a developer to set this up?',
    answer:
      'Someone needs to wire the webhook capture and the Conversions API call once — that part is code. Repeat Grow does this automatically: the click id is captured the moment the chat starts, and a built-in Settings page lets you turn on sending purchases back to Meta without touching any code yourself.',
  },
  {
    question: 'Does this work if the customer messages me again weeks later from a different ad?',
    answer:
      'The first ad click is kept as the attribution — first touch wins, since that is the ad that actually started the relationship. If a customer comes back from a new ad click after the old one has gone stale (Meta’s own event-acceptance window is 7 days), the newer click replaces it, so attribution never points at a click too old for Meta to use.',
  },
  {
    question: 'Will this work if my WhatsApp Business account has a billing or verification issue?',
    answer:
      'Receiving chats and sending Conversions API events are separate from Meta’s message-sending pipeline, so they typically keep working even when outbound message sending is blocked by an account issue — but always confirm with a real test event in Events Manager rather than assuming.',
  },
];

export default function ClickToWhatsAppAdsPost() {
  return (
    <BlogPostLayout post={POST} toc={TOC} faq={FAQ}>
      <p>
        You run Click-to-WhatsApp ads, orders come in, revenue is clearly up — and Ads Manager still
        shows almost no conversions. Not because the ads aren&apos;t working. Because the usual way of
        proving it, matching a spreadsheet of phone numbers against Meta&apos;s records, quietly fails
        for most real sales.
      </p>

      <h2 id="the-problem">Why phone-number matching misses most sales</h2>
      <p>
        The common fix is a manual offline-conversions upload: export your paid orders, export the
        phone number, upload a CSV to Events Manager, let Meta match it against the people who clicked
        your ads. In practice this rarely works as well as it sounds. A customer&apos;s order might carry
        a different number than the one they messaged you from. Country codes get formatted
        differently between your order system and Meta&apos;s records. A single typo breaks the match
        entirely. The result, in businesses we&apos;ve looked at, is often as low as one matched sale for
        every eight real ones &mdash; and every unmatched sale quietly tells Meta&apos;s ad algorithm that
        the ad that earned it did nothing.
      </p>
      <p>
        That matters beyond reporting. Meta&apos;s delivery system optimises toward whatever it can see
        converting. If eight out of nine real sales never get credited, the algorithm has almost no
        signal to learn from, and it spends your budget on guesswork instead of on the ad sets that
        are actually earning you money.
      </p>

      <h2 id="ctwa-clid">The piece that actually solves it: ctwa_clid</h2>
      <p>
        Meta already gives you a precise answer to &ldquo;which ad brought this customer&rdquo;, you just
        have to capture it at the right moment. When someone taps a Click-to-WhatsApp ad and sends
        their first message, WhatsApp&apos;s webhook delivers a <code>referral</code> object on that
        message carrying <code>source_id</code> (the ad), <code>headline</code>, and critically{' '}
        <code>ctwa_clid</code> &mdash; a unique id for that specific click. No phone-number guessing: this
        is Meta&apos;s own record of which ad click opened this exact conversation.
      </p>
      <p>
        The catch is that it only arrives on the <em>first</em> message of that conversation. If your
        system isn&apos;t listening for it right then, it&apos;s gone for good &mdash; which is the real reason
        most businesses never had this data to begin with, not because Meta doesn&apos;t provide it.
      </p>

      <h2 id="capi">Sending it back to Meta: Conversions API for Business Messaging</h2>
      <p>
        Capturing the click id only gets you half way. To actually credit a sale, you send a{' '}
        <code>Purchase</code> event back to Meta&apos;s Conversions API for Business Messaging, carrying
        that same <code>ctwa_clid</code> in <code>user_data</code>, with <code>action_source</code> set
        to <code>business_messaging</code> and the real sale amount in <code>custom_data</code>. Meta
        matches it straight back to the exact ad click, server to server &mdash; no CSV, no fuzzy phone
        matching, no delay waiting for an upload to process.
      </p>
      <p>
        This has to go to the right <strong>dataset</strong> in Events Manager &mdash; specifically the one
        linked to your WhatsApp Business Account, not a generic website/Pixel dataset for your online
        store. Sending to the wrong dataset is a common, silent way this setup fails: the call
        succeeds, nothing errors, and the numbers just never show up where you&apos;re looking for them.
      </p>

      <h2 id="what-triggers">What should count as a &ldquo;sale&rdquo;</h2>
      <p>
        The event should fire exactly once per real payment, which means picking a clear trigger and
        a stable event id so a retried webhook or an accidental double-click never counts the same
        sale twice. A few that work well in practice:
      </p>
      <ul>
        <li>
          <strong>A payment link getting paid</strong> &mdash; the cleanest signal, since it carries a
          real amount and a real payment id already.
        </li>
        <li>
          <strong>A manual &ldquo;mark as paid&rdquo; action</strong> for sales closed outside an automated
          payment flow (cash, bank transfer, in-person).
        </li>
        <li>
          <strong>A &ldquo;customer paid&rdquo; tag</strong> on the contact, for teams who already tag
          conversations as part of their workflow.
        </li>
      </ul>
      <p>
        Whichever trigger you use, build in your own de-duplication before you even call Meta &mdash;
        their Conversions API does not de-duplicate events for you, so a retry on your side has to be
        caught on your side.
      </p>

      <BlogDemoCta
        heading="Want this without building it yourself?"
        text="Repeat Grow captures the click id automatically on every ad-sourced chat, and sends the Purchase event back to Meta when a sale is marked paid — tag, button, or a Razorpay payment link. Book a free demo to see it set up on your own WhatsApp number."
      />

      <h2 id="setup">What you need in Events Manager</h2>
      <p>
        Three things, checked once before you rely on any of this: the correct dataset id (the one
        tied to your WABA, confirmed in Events Manager, not guessed from a list of dataset names), a
        system-user access token with the <code>whatsapp_business_manage_events</code> permission, and
        a successful test event &mdash; Events Manager&apos;s Test events tab will show it arrive in real
        time if everything is wired correctly.
      </p>

      <h2 id="checklist">How to tell it is actually working</h2>
      <ol>
        <li>Send a test event and confirm it appears in Events Manager &rarr; Test events.</li>
        <li>Make one real test purchase on a contact that came from a real ad click, and confirm the Purchase count in the dataset goes up.</li>
        <li>
          Wait 24 hours, then check Ads Manager &rarr; the Offline/Messaging purchases column for the
          campaign that sent the click. If it stays at zero after a real, confirmed sale, something in
          the setup &mdash; usually the dataset id &mdash; is wrong, not the ad.
        </li>
      </ol>
      <p>
        Read more on how Repeat Grow handles Click-to-WhatsApp leads from the very first message in{' '}
        <Link href="/blog/whatsapp-ai-chatbot-no-code">our guide to WhatsApp AI chatbots</Link>, which
        covers answering those leads automatically once they land in your inbox.
      </p>
    </BlogPostLayout>
  );
}
