import type { Metadata } from 'next';
import Link from 'next/link';

import { getPost } from '@/lib/blog';
import { BlogDemoCta, BlogPostLayout, type FaqItem, type TocItem } from '@/components/blog/post-layout';

const POST = getPost('whatsapp-ai-chatbot-no-code');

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
  { id: 'what-no-code-means', label: 'What "no code" actually means here' },
  { id: 'knowledge-base', label: 'Teaching it what to say' },
  { id: 'rules', label: 'Rules, tone, and when it should stay quiet' },
  { id: 'handoff', label: 'Handing off to a human' },
  { id: 'products', label: 'Answering product questions, not just FAQs' },
  { id: 'test-first', label: 'Test it before customers ever see it' },
];

const FAQ: FaqItem[] = [
  {
    question: 'Can the chatbot make things up if I don’t have an answer written down?',
    answer:
      'A well-built WhatsApp chatbot is instructed to answer only from what it was actually given — your knowledge base — and to say honestly that it doesn’t have that detail rather than guess. If a fact isn’t in the knowledge base, the right behaviour is "I’m not sure, let me check" or a hand-off, never an invented price or policy.',
  },
  {
    question: 'How does it learn about my products and prices without me typing them in?',
    answer:
      'You can point it at your website and it reads the real content itself, or upload a PDF (a menu, a price list, a policy document) and it extracts the text directly — no manual retyping. Pasted text still works too, and all the sources combine into one knowledge base.',
  },
  {
    question: 'What stops it from replying while my team is already handling a chat?',
    answer:
      'It should automatically stay quiet for a set period after a human agent sends a message in that chat, and step aside entirely once a conversation is handed off, resuming only if nobody picks it up after a reasonable wait — so it never talks over a real person mid-conversation.',
  },
  {
    question: 'Does it work in Hindi or other Indian languages?',
    answer:
      'Yes, if you tell it to — a line in its instructions like "reply in Hinglish if the customer writes in Hindi" is usually enough, since the underlying model already understands and writes in Indian languages without any extra setup.',
  },
  {
    question: 'Can it actually place an order or just talk about products?',
    answer:
      'A chatbot built on plain text generation shouldn’t claim to place orders, cancel them, or issue refunds — it has no way to know if that actually happened. The safer design is to let it recommend and share products (and a payment link), while anything that changes a real order gets handed to a person or a dedicated order flow.',
  },
];

export default function WhatsAppChatbotNoCodePost() {
  return (
    <BlogPostLayout post={POST} toc={TOC} faq={FAQ}>
      <p>
        Most small businesses rule out a WhatsApp chatbot the moment someone says &ldquo;you&apos;ll need
        a developer and a training dataset.&rdquo; That used to be true. It isn&apos;t any more — you can
        have a working one answering real customers within the hour, built from a Settings page, not a
        codebase.
      </p>

      <h2 id="what-no-code-means">What &ldquo;no code&rdquo; actually means here</h2>
      <p>
        There&apos;s no model to train and no conversation flowchart to design. You give the chatbot
        three things &mdash; what it should know, how it should talk, and when it should step aside for a
        person &mdash; and a general-purpose AI model (not a custom one trained on your data) handles the
        actual conversation, grounded strictly in what you gave it.
      </p>

      <h2 id="knowledge-base">Teaching it what to say</h2>
      <p>The knowledge base is the one thing that actually determines what the bot can answer correctly. Three ways to fill it:</p>
      <ul>
        <li>
          <strong>Paste it directly</strong> &mdash; menu, prices, timings, delivery area, policies,
          FAQs, written in plain language, the same way you&apos;d explain it to a new hire.
        </li>
        <li>
          <strong>Give it your website URL</strong> &mdash; it fetches the real page and pulls out the
          business-relevant content itself: products, pricing, hours, policies. No copy-pasting your
          own site back into a text box.
        </li>
        <li>
          <strong>Upload a PDF</strong> &mdash; a menu, a price list, a terms document. The file is read
          directly and the text extracted; nobody has to retype a 12-page PDF by hand.
        </li>
      </ul>
      <p>
        All three merge into one knowledge base at reply time, so a business can paste its core facts,
        link its website for anything that changes often, and upload a PDF for a seasonal menu, without
        picking just one source.
      </p>

      <h2 id="rules">Rules, tone, and when it should stay quiet</h2>
      <p>
        A short instructions field handles the rest of the personality: reply in Hinglish, never offer
        a discount, always share the order link rather than take payment details in chat, sound
        friendly but brief. This is where you also set how it should behave when something&apos;s
        missing &mdash; the honest answer is always better than a confident wrong one.
      </p>

      <h2 id="handoff">Handing off to a human</h2>
      <p>
        A chatbot that never lets a person take over is a liability, not a feature. The useful
        behaviour: it stops replying automatically for a while after a human agent sends a message in
        that chat (so it never talks over your team), it steps aside completely when a conversation is
        explicitly handed off, and it resumes on its own if nobody from the team picks the chat back up
        after a reasonable wait &mdash; so a customer is never left stuck between &ldquo;the bot went quiet&rdquo;
        and &ldquo;nobody replied.&rdquo;
      </p>

      <BlogDemoCta
        heading="See it answer from your own menu or website"
        text="Repeat Grow's AI chatbot reads your website or a PDF directly — paste nothing, type nothing. Book a free demo and we'll set it up live on a test number from your actual content."
      />

      <h2 id="products">Answering product questions, not just FAQs</h2>
      <p>
        If you run a catalog (a Shopify or WooCommerce store, or products added directly), a well-built
        chatbot should be able to search it when a customer asks &ldquo;do you have this in blue?&rdquo; or
        &ldquo;show me your t-shirts,&rdquo; and reply with real product cards &mdash; photo, price, link &mdash;
        pulled from the live catalog rather than guessed from text. That keeps prices and stock
        accurate even as your catalog changes, since the chatbot is searching it live, not memorising
        a snapshot.
      </p>

      <h2 id="test-first">Test it before customers ever see it</h2>
      <p>
        Before turning it on, run it against a handful of real questions customers actually ask &mdash;
        &ldquo;are you open now?&rdquo;, &ldquo;do you deliver to my area?&rdquo;, &ldquo;I want to talk to someone&rdquo; &mdash; in a
        test chat that never sends anything to WhatsApp. If it handles those cleanly and hands off
        correctly on the last one, it&apos;s ready. If you&apos;re also running{' '}
        <Link href="/blog/click-to-whatsapp-ads-lead-tracking">Click-to-WhatsApp ads</Link>, the same
        chatbot is usually the first thing a new ad lead talks to, so it&apos;s worth testing with that in
        mind.
      </p>
    </BlogPostLayout>
  );
}
