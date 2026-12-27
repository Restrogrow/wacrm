import type { Metadata } from 'next';
import Link from 'next/link';

import { getPost } from '@/lib/blog';
import { BlogDemoCta, BlogPostLayout, type FaqItem, type TocItem } from '@/components/blog/post-layout';

const POST = getPost('whatsapp-green-tick-verified-badge');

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
  { id: 'what-it-is', label: 'What the green tick actually is' },
  { id: 'what-it-needs', label: 'What Meta looks for before granting it' },
  { id: 'why-declined', label: 'Why many fully-compliant numbers never get it' },
  { id: 'what-you-control', label: 'What you can actually control' },
  { id: 'checklist', label: 'Before you apply' },
];

const FAQ: FaqItem[] = [
  {
    question: 'Does losing or not having the green tick stop my WhatsApp API number from sending messages?',
    answer:
      'No. The green tick is a brand-recognition badge layered on top of an already-approved WhatsApp Business number — it changes nothing about template approval, messaging limits or billing. A fully compliant, actively-messaging business can run indefinitely without it.',
  },
  {
    question: 'Is the green tick the same thing as Meta Business verification?',
    answer:
      'No, and this is the most common confusion. Meta Business verification confirms your business is real and gets your WhatsApp Business Account approved to send at all. The green tick is a separate, later review of whether Meta considers your specific brand notable enough to mark as an Official Business Account.',
  },
  {
    question: 'Can a small, local business realistically get it?',
    answer:
      'Rarely, and it is not a compliance gate you can satisfy with paperwork — Meta is judging public brand recognition (press coverage, app store presence, a large existing following), not how well-run the business is. Most small and mid-size businesses, even ones with excellent WhatsApp compliance records, are not granted it.',
  },
  {
    question: 'Can I pay to get the green tick faster?',
    answer:
      'No. It is not a paid feature or an upsell from your BSP or Tech Provider — anyone offering to guarantee it for a fee is not describing how Meta actually reviews these applications.',
  },
  {
    question: 'Can the badge be removed later?',
    answer:
      'Yes — Meta can revoke Official Business Account status if the brand no longer meets its criteria or the account changes significantly (a rename, a change of business, policy issues), so it is reviewed periodically, not granted permanently.',
  },
];

export default function GreenTickPost() {
  return (
    <BlogPostLayout post={POST} toc={TOC} faq={FAQ}>
      <p>
        Every few weeks a business that has been messaging customers on WhatsApp for months asks the
        same question: why doesn&apos;t their number have the little green checkmark next to the name,
        when a competitor&apos;s does? The honest answer is that the green tick and a working WhatsApp
        Business API number are two separate things, judged by two separate processes — and getting
        the first doesn&apos;t get you the second.
      </p>

      <h2 id="what-it-is">What the green tick actually is</h2>
      <p>
        The badge marks what Meta calls an Official Business Account (OBA). It sits next to the
        display name in a chat and in search, the same way a verified checkmark works on other Meta
        platforms. It is purely a recognition signal for the person on the other end of the chat — it
        does not unlock extra API features, higher messaging limits, or cheaper per-conversation
        pricing.
      </p>
      <p>
        That is separate from basic WhatsApp Business Account approval, which is the process that gets
        a number live and able to send template messages in the first place. A number can be fully
        approved, verified and actively billing conversations with zero issues, and still never carry
        the badge.
      </p>

      <h2 id="what-it-needs">What Meta looks for before granting it</h2>
      <p>
        Meta&apos;s own published criteria are deliberately broad, but in practice reviewers are
        checking for public notability rather than account hygiene:
      </p>
      <ul>
        <li>A business that is authentic, complete and accurate on Meta&apos;s own Business Manager.</li>
        <li>
          A display name that matches the business&apos;s real, publicly known name — not a campaign
          name or a sub-brand.
        </li>
        <li>
          Evidence the brand is already well known outside WhatsApp: independent press coverage, a
          notable app store presence, a large and verifiable social following, or similar public proof.
        </li>
      </ul>
      <p>
        That last point is the one most applications fail on, and it has nothing to do with how the
        WhatsApp number itself is run.
      </p>

      <BlogDemoCta
        heading="Getting the number live comes first either way"
        text="Whether or not a brand ever qualifies for the green tick, the number still has to be properly verified, templates approved and messages actually delivering. Repeat Grow handles that setup end to end — book a free demo to see your own WhatsApp number connected and sending."
      />

      <h2 id="why-declined">Why many fully-compliant numbers never get it</h2>
      <p>
        This is the part that surprises people: the badge isn&apos;t a reward for good behaviour on
        WhatsApp. A business can have a spotless messaging history, zero quality-rating issues, and
        years of active use, and still be declined — because the review is about whether the brand is
        notable enough for Meta to vouch for publicly, which is a different question from whether the
        account is trustworthy. Most local and regional businesses, even strong ones, simply don&apos;t
        clear that bar, and that is expected rather than a sign something is wrong with the account.
      </p>

      <h2 id="what-you-control">What you can actually control</h2>
      <p>
        A few things genuinely improve the odds, even though none of them guarantee approval:
      </p>
      <ol>
        <li>
          Keep the display name, website and public profile consistent with the business&apos;s real,
          legally registered name — a mismatch is an easy, avoidable rejection reason.
        </li>
        <li>
          Apply through your Tech Provider or BSP once Meta Business verification is already complete,
          since OBA review only runs on top of an already-verified business.
        </li>
        <li>
          Reapply after a genuine milestone that changes public notability — a funding announcement, a
          major press feature, crossing a large follower or app-install count — rather than repeatedly
          reapplying with no change in the underlying evidence.
        </li>
      </ol>

      <h2 id="checklist">Before you apply</h2>
      <ol>
        <li>
          Confirm Meta Business verification is fully complete first — OBA review isn&apos;t considered
          until that is done. See{' '}
          <Link href="/blog/whatsapp-business-api-verification-guide">
            our step-by-step WhatsApp Business API verification guide
          </Link>{' '}
          if that part isn&apos;t finished yet.
        </li>
        <li>Make sure the display name exactly matches your real, publicly recognised business name.</li>
        <li>
          Gather concrete public-notability evidence — press links, app store listings, follower
          counts — rather than submitting with none and hoping.
        </li>
        <li>
          Treat a decline as normal, not a sign of a broken account, and keep messaging normally while
          you wait for a milestone worth reapplying on.
        </li>
      </ol>
    </BlogPostLayout>
  );
}
