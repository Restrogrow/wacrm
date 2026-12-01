import type { Metadata } from 'next';
import Link from 'next/link';

import { getPost } from '@/lib/blog';
import { BlogDemoCta, BlogPostLayout, type FaqItem, type TocItem } from '@/components/blog/post-layout';

const POST = getPost('whatsapp-business-app-vs-api');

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
  { id: 'short-answer', label: 'The short answer' },
  { id: 'the-app', label: 'WhatsApp Business app: what it is actually for' },
  { id: 'the-api', label: 'WhatsApp Business API: what changes' },
  { id: 'comparison', label: 'Side by side' },
  { id: 'signs', label: 'Signs you have outgrown the app' },
  { id: 'switching', label: 'What switching actually involves' },
];

const FAQ: FaqItem[] = [
  {
    question: 'Can I use the WhatsApp Business app and the API on the same number?',
    answer:
      'No — a number is connected to one or the other. Moving a number from the app to the API migrates it; moving back to the app afterwards is possible but loses the setup you built on the API side (automations, integrations, chat history outside what you export).',
  },
  {
    question: 'Is the WhatsApp Business API free?',
    answer:
      'The platform itself has no licence fee from Meta, but conversations and templates are billed per message by Meta once you are sending real volume, and most businesses use it through a CRM or provider rather than calling Meta’s API directly, which usually adds its own platform cost. Check current rates before assuming either is free.',
  },
  {
    question: 'Do I need a developer to set up the WhatsApp Business API?',
    answer:
      'Not if you go through a provider or CRM that handles the technical setup — Meta’s Embedded Signup flow lets a non-technical business owner connect a number in a few clicks through a provider’s dashboard, no code required on your side.',
  },
  {
    question: 'Will my customers notice a difference when I switch?',
    answer:
      'Not in how they chat with you — it still looks like a normal WhatsApp conversation. What changes is what happens on your side: more than one person can reply, replies can be automated, and marketing messages need a different approval step (templates) that the app doesn’t require.',
  },
  {
    question: 'What is the green tick, and does it come with the API?',
    answer:
      'The green tick (official business account badge) is a separate Meta verification, not an automatic part of switching to the API — you can be on the API without it, and in rare cases have it on the regular Business app. It’s worth applying for once your business is verified and sending real volume, but it’s not a reason by itself to switch.',
  },
];

export default function WhatsAppAppVsApiPost() {
  return (
    <BlogPostLayout post={POST} toc={TOC} faq={FAQ}>
      <p>
        &ldquo;WhatsApp Business&rdquo; quietly means two very different things: a free app you install on
        a phone, and a platform your business connects to through a provider. Both send messages on
        WhatsApp. What you can actually do with them is not close.
      </p>

      <h2 id="short-answer">The short answer</h2>
      <p>
        If one person answers WhatsApp for your business and you don&apos;t need automated replies, the{' '}
        <strong>app</strong> is enough and genuinely free. If more than one person needs to answer, you
        want any kind of automation, or you want to send order updates or offers at scale, you need the{' '}
        <strong>API</strong>.
      </p>

      <h2 id="the-app">WhatsApp Business app: what it is actually for</h2>
      <p>
        It&apos;s the regular WhatsApp app with a business profile on top &mdash; catalog, quick replies,
        automated away messages, a business hours label. It runs on one phone, logged in from one
        device at a time (companion devices can view chats, but the number itself lives on that one
        phone). It was built for a single person, or a very small team sharing one device, to handle
        WhatsApp directly.
      </p>

      <h2 id="the-api">WhatsApp Business API: what changes</h2>
      <p>
        The API isn&apos;t an app at all &mdash; it&apos;s a way for your own systems (or, more commonly, a CRM
        built on top of it) to send and receive WhatsApp messages. That unlocks three things the app
        structurally cannot do:
      </p>
      <ul>
        <li>
          <strong>More than one person answering at once</strong>, from a shared inbox, without passing
          a phone around.
        </li>
        <li>
          <strong>Automated and AI replies</strong>, order notifications, and broadcasts triggered by
          your own systems rather than typed by hand.
        </li>
        <li>
          <strong>Integrations</strong> &mdash; a Shopify order can trigger a WhatsApp confirmation, a
          Calendly booking can trigger a reminder, without anyone touching a phone.
        </li>
      </ul>
      <p>
        The trade-off: marketing-style messages need to go through an approved <strong>template</strong>{' '}
        (Meta reviews the wording before it can be sent outside a live conversation), and you
        connect through a provider&apos;s dashboard rather than installing an app.
      </p>

      <h2 id="comparison">Side by side</h2>
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th></th>
              <th>WhatsApp Business app</th>
              <th>WhatsApp Business API</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Who can reply</td>
              <td>One phone, one person at a time</td>
              <td>Whole team, shared inbox</td>
            </tr>
            <tr>
              <td>Automation / AI replies</td>
              <td>Basic away messages only</td>
              <td>Full automations, AI chatbot</td>
            </tr>
            <tr>
              <td>Bulk / marketing messages</td>
              <td>Not supported (risks a ban)</td>
              <td>Supported via approved templates</td>
            </tr>
            <tr>
              <td>Integrations (Shopify, Calendly, etc.)</td>
              <td>None</td>
              <td>Yes</td>
            </tr>
            <tr>
              <td>Setup</td>
              <td>Install the app</td>
              <td>Connect through a provider/CRM</td>
            </tr>
            <tr>
              <td>Cost</td>
              <td>Free</td>
              <td>Per-message billing from Meta, usually plus a provider fee</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2 id="signs">Signs you have outgrown the app</h2>
      <ul>
        <li>Two or more people are logging into the same phone to answer chats.</li>
        <li>You&apos;re typing the same order-confirmation or delivery message by hand, repeatedly.</li>
        <li>You want to send an offer to a list of customers and the app won&apos;t let you.</li>
        <li>You&apos;re copying order details from Shopify (or another store) into WhatsApp by hand.</li>
        <li>You want any kind of AI or automated reply when the team is offline.</li>
      </ul>
      <p>Any one of these is a genuine reason to move; most businesses that switch have three or four at once.</p>

      <BlogDemoCta
        heading="Thinking about moving to the API?"
        text="Repeat Grow connects your number through WhatsApp's official Embedded Signup — no code, a shared team inbox, automations and an AI chatbot from day one. Book a free demo to see your number connected live."
      />

      <h2 id="switching">What switching actually involves</h2>
      <p>
        Your existing number can move to the API, but chat history on the app doesn&apos;t carry over
        automatically &mdash; export anything you need to keep first. After that it&apos;s mostly Meta
        Business verification and connecting the number through a provider&apos;s dashboard; see our{' '}
        <Link href="/blog/whatsapp-business-api-verification-guide">step-by-step verification guide</Link>{' '}
        for exactly what Meta asks for. Once connected, the number keeps working on WhatsApp exactly as
        your customers already know it &mdash; the change is entirely on your side.
      </p>
    </BlogPostLayout>
  );
}
