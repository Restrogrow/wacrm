import type { Metadata } from 'next';
import Link from 'next/link';

import { getPost } from '@/lib/blog';
import { BlogDemoCta, BlogPostLayout, type FaqItem, type TocItem } from '@/components/blog/post-layout';

const POST = getPost('shared-whatsapp-team-inbox');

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
  { id: 'the-problem', label: 'The problem a shared inbox solves' },
  { id: 'ownership', label: 'Conversation ownership' },
  { id: 'notes', label: 'Internal notes vs customer-visible replies' },
  { id: 'routing', label: 'Routing new conversations' },
  { id: 'what-stays-same', label: 'What does not change for the customer' },
  { id: 'checklist', label: 'How to tell it is working' },
];

const FAQ: FaqItem[] = [
  {
    question: 'Can the customer tell which agent is replying?',
    answer:
      'No, not unless the business chooses to sign messages — the customer sees one WhatsApp Business identity throughout, the same name and photo regardless of which agent is typing. Assignment and notes are entirely internal.',
  },
  {
    question: 'Does every agent need their own WhatsApp number?',
    answer:
      'No. This is the whole point of an API-based number over the regular WhatsApp Business app — one number, one shared inbox, any number of agent seats, rather than one phone that only one person can be logged into at a time.',
  },
  {
    question: 'What stops two agents from replying to the same message at once?',
    answer:
      'Assigning a conversation to one agent is what prevents it in practice — once a chat is claimed, it is visibly taken, so a second agent sees it is being handled before they type a reply instead of finding out after sending a duplicate or contradictory one.',
  },
  {
    question: 'Is this different from WhatsApp Business app\u2019s linked devices?',
    answer:
      'Yes — linked devices just mirrors the same single inbox onto a few extra phones or computers, with no concept of who owns which conversation. Nothing stops two linked devices from replying to the same chat at the same moment, which is exactly the problem a real shared inbox is built to prevent.',
  },
  {
    question: 'Does routing mean conversations get assigned without a human deciding?',
    answer:
      'It can, if you set it up that way — new conversations can be distributed round robin across available agents, or routed by business hours, so nobody has to manually pick through an unassigned queue. Any agent can still reassign a conversation by hand when a particular one needs a specific person.',
  },
];

export default function SharedTeamInboxPost() {
  return (
    <BlogPostLayout post={POST} toc={TOC} faq={FAQ}>
      <p>
        The WhatsApp Business app solves exactly one problem: a single business, one phone, one
        person typing. The moment a business grows past that &mdash; a second support agent, a sales
        team, anyone working shifts &mdash; the app runs out of road, and most people&apos;s first fix is
        linked devices. That removes the one-phone limit, but it doesn&apos;t solve the actual problem
        that shows up next: two people now looking at the same inbox with no way to tell who is
        handling what.
      </p>

      <h2 id="the-problem">The problem a shared inbox solves</h2>
      <p>
        Put two agents in front of the same WhatsApp conversation with no coordination, and the
        predictable failure mode is two different replies to the same customer within a minute of each
        other &mdash; sometimes contradicting each other, sometimes just both agents re-asking the same
        question the customer already answered. The customer experiences a business that clearly
        isn&apos;t talking to itself. None of this is an agent problem; it&apos;s a missing-ownership
        problem, and it shows up at exactly the headcount where a business starts needing more than one
        person to keep up.
      </p>

      <h2 id="ownership">Conversation ownership</h2>
      <p>
        The fix is making every open conversation visibly belong to one agent at a time. Once someone
        claims a chat &mdash; or it&apos;s assigned to them &mdash; the rest of the team sees it&apos;s taken
        before they open it, not after they&apos;ve already sent a reply. Reassigning is still one click
        when a conversation genuinely needs to move &mdash; a shift change, an escalation, someone going
        on leave &mdash; the point isn&apos;t to lock conversations down, it&apos;s to make sure exactly one
        person is driving at any given moment.
      </p>

      <h2 id="notes">Internal notes vs customer-visible replies</h2>
      <p>
        Handoffs need context, and that context should never leak into the customer&apos;s chat. A
        separate internal-notes channel, visible only to the team and sitting right alongside the real
        conversation, is what makes a handoff useful: &ldquo;already offered a replacement, waiting on
        warehouse confirmation, don&apos;t repeat the refund question&rdquo; saves the next agent from
        re-reading the whole thread or, worse, asking the customer to repeat themselves.
      </p>

      <BlogDemoCta
        heading="This is already built into Repeat Grow's inbox"
        text="Assigning conversations, round-robin routing for new chats, and a separate internal-notes thread alongside every conversation are all part of Repeat Grow out of the box. Book a free demo to see your team working the same WhatsApp number without stepping on each other."
      />

      <h2 id="routing">Routing new conversations</h2>
      <p>
        Ownership handles conversations already in progress; routing decides where a brand-new one
        lands in the first place. Round robin spreads fresh conversations evenly across whoever is
        online, instead of every new chat appearing in everyone&apos;s queue at once and relying on
        agents to sort out among themselves who takes it. Routing by business hours keeps conversations
        from queuing up on an agent who isn&apos;t working yet. None of this stops a human from manually
        reassigning a specific conversation afterwards &mdash; routing just decides the starting point.
      </p>

      <h2 id="what-stays-same">What does not change for the customer</h2>
      <p>
        All of this machinery is invisible from the customer&apos;s side. They still see one WhatsApp
        Business profile, one name, one photo, and one continuous conversation &mdash; whichever agent is
        behind it this week. The team-side coordination exists so that single identity stays coherent
        as more people work behind it, not so the customer has to learn anything new.
      </p>

      <h2 id="checklist">How to tell it is working</h2>
      <ol>
        <li>
          Have two agents open the same unassigned conversation at once and confirm claiming it on one
          screen marks it taken on the other before either of them types a reply.
        </li>
        <li>
          Leave an internal note on a conversation and confirm it never appears in the actual WhatsApp
          thread the customer can see.
        </li>
        <li>
          Send a handful of test messages from different numbers and confirm they land across agents
          roughly evenly rather than piling onto one person.
        </li>
        <li>
          Reassign an in-progress conversation mid-thread and confirm the new agent can see the full
          history and any notes left before them.
        </li>
      </ol>
      <p>
        If the team splitting this work is also fielding the same questions over and over, pairing a
        shared inbox with{' '}
        <Link href="/blog/whatsapp-ai-chatbot-no-code">
          an AI chatbot for the repetitive first reply
        </Link>{' '}
        is usually the next thing worth setting up &mdash; it only hands a conversation to an agent once
        it actually needs one.
      </p>
    </BlogPostLayout>
  );
}
