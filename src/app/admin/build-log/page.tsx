import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Build log',
};

type Pill = 'shipped' | 'action' | 'waiting';

interface LogItem {
  pill: Pill;
  tag?: string;
  title: ReactNode;
  desc?: ReactNode;
}

interface LogDay {
  date: string;
  items: LogItem[];
}

const PILL_STYLE: Record<Pill, { label: string; className: string }> = {
  shipped: { label: 'Shipped', className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' },
  action: { label: 'Needs your action', className: 'bg-amber-500/15 text-amber-700 dark:text-amber-400' },
  waiting: { label: 'Waiting on you / Meta', className: 'bg-violet-500/15 text-violet-700 dark:text-violet-400' },
};

// Newest day first. Add a new LogDay block at the top whenever there's
// meaningful shipped work to record — this is the one running log, keep
// adding to it rather than letting it go stale.
const LOG: LogDay[] = [
  {
    date: '29 Dec 2026',
    items: [
      {
        pill: 'shipped',
        title: 'Failed WhatsApp template messages now retry themselves',
        desc: (
          <>
            A client flagged that order-placed and utility/marketing messages sometimes fail with no automatic
            recovery. Checked first: the daily sent/delivered/read/failed breakdown they wanted already exists
            at <code>/reports</code>, per account. What was genuinely missing was retry — reused the existing
            billing-hold release machinery (same cron, same 5-attempt cap) so a message Meta fails for a
            temporary reason (rate limit, a Meta-side hiccup) gets automatically re-queued and resent, instead
            of just sitting there failed. Non-temporary failures (bad template, number not on WhatsApp, policy)
            still fail immediately, unchanged. Broadcasts already have their own retry/backoff and weren&apos;t
            touched.
          </>
        ),
      },
    ],
  },
  {
    date: '27 Dec 2026',
    items: [
      {
        pill: 'shipped',
        title: 'Facebook Page posts were silently broken for every connected Page, platform-wide',
        desc: (
          <>
            Root cause: a malformed query string in <code>fetchPagePosts</code> — <code>&amp;limit=10</code> was
            getting URL-encoded as part of the <code>fields</code> parameter instead of being its own query param,
            so Meta returned zero posts for every single Facebook Page on the app, not just one account. Fixed,
            tested (157/157 files, 1724/1724 tests), deployed and verified live against two real Pages.
          </>
        ),
      },
      {
        pill: 'shipped',
        title: 'Backfilled 5,583 historical template messages missing their real text',
        desc: (
          <>
            Reconstructed <code>content_text</code> from each message&apos;s stored <code>send_params</code> plus
            the account&apos;s real template body, with a repair pass on <code>conversations.last_message_text</code>{' '}
            wherever it still showed the old <code>[template]</code> placeholder. Non-destructive by design — only
            touched rows that were genuinely null. 233 rows were unrecoverable (no stored params), as expected.
          </>
        ),
      },
      {
        pill: 'waiting',
        title: (
          <>
            Meta App Review resubmitted — <code>pages_show_list</code>, <code>pages_read_engagement</code>,{' '}
            <code>ads_read</code>
          </>
        ),
        desc: (
          <>
            Prior submission was rejected over a screencast that didn&apos;t show the full login + permission-grant
            + end-to-end flow. Re-recorded one covering all of it, fixed a stray &quot;ads_management&quot;
            reference in the reviewer instructions to correctly say <code>ads_read</code>, and resubmitted. Meta
            says most reviews land within ~20 days.
          </>
        ),
      },
      {
        pill: 'shipped',
        tag: 'SEO',
        title: '2 new blog posts published, indexing requested with Google',
        desc: (
          <>
            Last post was 15 days old. New posts: a shared-WhatsApp-team-inbox guide (conversation assignment,
            internal notes, round-robin routing) and a WhatsApp green-tick guide (clears up the common confusion
            with API/WABA approval). Got Search Console access working under the team&apos;s Google account and
            manually requested priority indexing for both URLs.
          </>
        ),
      },
    ],
  },
  {
    date: '26 Nov 2026',
    items: [
      {
        pill: 'action',
        tag: 'Zero Code · COD',
        title:
          'Order total drops the ₹, new "Amount paid" variable, Razorpay balance-payment-link button',
        desc: (
          <>
            Shopify automatic messages: <code>order_total</code> is now a plain number (fixes the double-₹ in
            templates), new <code>amount_paid</code> variable, and a &quot;Payment link for balance&quot; button
            that creates a 48-hour Razorpay link for the COD balance and marks the order paid + tagged{' '}
            <code>cod-to-prepaid</code> once it&apos;s paid. Needs: (1) migration 105 pasted in Supabase, (2) a
            Shopify CLI scope deploy for <code>write_orders</code> — likely triggers an App Store re-review, and
            existing merchants need to reconnect once it&apos;s live.
          </>
        ),
      },
    ],
  },
  {
    date: '20–25 Nov 2026',
    items: [
      {
        pill: 'shipped',
        title: '"COD out for delivery" automatic-message slot',
        desc: (
          <>
            New Shopify event slot alongside &quot;COD order placed,&quot; same pattern: falls back to the plain
            &quot;Out for delivery&quot; steps when switched off, new <code>amount_due</code> variable.
          </>
        ),
      },
      {
        pill: 'shipped',
        title: 'Pricing page + whole-site sync to the official Nov 2026 sheet',
        desc: (
          <>
            Fixed drift along the way: chatbot was wrongly gated behind Growth, AI quota was daily instead of
            monthly, 3 missing Growth+ feature gates, stale competitor-comparison numbers, a robots.txt gap, and a
            couple of homepage bugs.
          </>
        ),
      },
      {
        pill: 'shipped',
        title: 'Full codebase bug & security sweep',
        desc: (
          <>
            Found and fixed a Next.js CVE that was silently blocking every production build, and a completely
            broken CI pipeline (Node version mismatch + GitHub&apos;s <code>ubuntu-latest</code> moving under us).
            Also cleared out dead code.
          </>
        ),
      },
      { pill: 'shipped', title: '3 SEO blog posts published' },
      {
        pill: 'waiting',
        title: '2 mergeable bug-fix PRs sitting open',
        desc: <>#36 and #37 — both verified clean, just need your go-ahead to merge. I can&apos;t merge them myself.</>,
      },
    ],
  },
  {
    date: '9–20 Nov 2026',
    items: [
      {
        pill: 'shipped',
        tag: '#48',
        title: 'Shopify Billing API for App Store merchants',
        desc: 'Requirement 1.2.1 — fee withheld from Shopify App Store accounts at the Billing API level.',
      },
      {
        pill: 'shipped',
        tag: '#48',
        title: '10% management fee on WhatsApp spend',
        desc: 'True commission wasn\u2019t possible (Meta bills clients directly, needs Solution Partner status) — shipped as a withheld fee instead.',
      },
      { pill: 'shipped', tag: '#47', title: 'Broadcast pacing + admin impersonation' },
      {
        pill: 'shipped',
        title: 'AI credits — live and enforced on every account',
        desc: 'Per-plan allowances are safety ceilings, set from the credit ledger, not a pricing lever.',
      },
      { pill: 'shipped', tag: 'Mom Perfumes', title: 'Set Mom Perfumes to Pro plan, ₹3,999/month' },
      {
        pill: 'shipped',
        tag: 'Mom Perfumes',
        title: 'Recovered WhatsApp templates that disappeared after a reconnect',
        desc:
          'Root cause: a new WABA on reconnect plus an RLS policy hiding rows tagged to the old WABA. Resubmitted the templates and requeued the failed messages — no content lost. A Meta billing hold on their account is their own action item, not something I could fix.',
      },
      {
        pill: 'shipped',
        tag: 'Mom Perfumes',
        title: '33,659 Shopify contacts imported',
        desc: (
          <>
            With WhatsApp consent and expired-trial flags applied. Scripts kept in <code>wacrm/scripts</code> for
            reuse.
          </>
        ),
      },
    ],
  },
];

const COUNTS = LOG.flatMap((d) => d.items).reduce(
  (acc, item) => {
    acc[item.pill] += 1;
    return acc;
  },
  { shipped: 0, action: 0, waiting: 0 } as Record<Pill, number>,
);

export default function BuildLogPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-6">
      <header>
        <Link href="/admin" className="text-muted-foreground hover:text-foreground text-sm">
          &larr; Admin dashboard
        </Link>
        <h1 className="mt-2 text-xl font-bold tracking-tight">Build log</h1>
        <p className="text-muted-foreground mt-1 max-w-[58ch] text-sm">
          Everything shipped on the Repeat Grow / wacrm codebase, newest first. &quot;Needs your action&quot;
          means code is written and pushed, but something only you can do — paste a migration, confirm a
          decision, deploy a Shopify scope change — before it&apos;s actually live.
        </p>
      </header>

      <section className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl border">
        <div className="bg-card p-4">
          <div className="text-xl font-extrabold tabular-nums">{COUNTS.shipped}</div>
          <div className="text-muted-foreground mt-0.5 text-xs tracking-wide uppercase">Shipped this log</div>
        </div>
        <div className="bg-card p-4">
          <div className="text-xl font-extrabold tabular-nums">{COUNTS.action}</div>
          <div className="text-muted-foreground mt-0.5 text-xs tracking-wide uppercase">Need your action</div>
        </div>
        <div className="bg-card p-4">
          <div className="text-xl font-extrabold tabular-nums">{COUNTS.waiting}</div>
          <div className="text-muted-foreground mt-0.5 text-xs tracking-wide uppercase">Waiting on you / Meta</div>
        </div>
      </section>

      {LOG.map((day) => (
        <section key={day.date} className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="text-muted-foreground text-xs font-bold tracking-wide uppercase">{day.date}</span>
            <span className="border-border h-px flex-1 border-t" />
          </div>
          <div className="space-y-2.5">
            {day.items.map((item, i) => (
              <div key={i} className="border-border rounded-xl border p-4">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[0.68rem] font-bold tracking-wide uppercase ${PILL_STYLE[item.pill].className}`}
                  >
                    {PILL_STYLE[item.pill].label}
                  </span>
                  {item.tag && (
                    <span className="border-border text-muted-foreground rounded-full border px-2 py-0.5 text-xs">
                      {item.tag}
                    </span>
                  )}
                </div>
                <div className="text-sm font-semibold">{item.title}</div>
                {item.desc && <p className="text-muted-foreground mt-1 text-sm">{item.desc}</p>}
              </div>
            ))}
          </div>
        </section>
      ))}

      <footer className="border-border text-muted-foreground border-t pt-5 text-xs">
        Build log for <code>D:\whatsapp crm\wacrm</code>. Kept in one place on purpose — same page every time,
        updated whenever there&apos;s new work to show.
      </footer>
    </div>
  );
}
