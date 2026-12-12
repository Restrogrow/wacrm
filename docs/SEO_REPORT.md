# SEO report

Status of repeatgrow.com's technical SEO and content, checked directly
against the live site. Update this file (don't create a new one) the
next time someone does an SEO pass — keep one running history instead
of scattering notes across chats.

## 1 Dec 2026 — technical audit + 3 new blog posts

**Technical checks run directly against production (`curl`, no login needed):**

- `robots.txt` — live, correct. AI crawlers (GPTBot, ClaudeBot,
  PerplexityBot, etc.) and `*` both allowed on public routes; all
  authenticated app routes (`/dashboard`, `/inbox`, `/settings`, …)
  disallowed. `Sitemap:` line present.
- `sitemap.xml` — live, 200, 35 URLs (now 39 after this pass). Every
  single URL checked individually returns HTTP 200 — no broken links in
  the sitemap.
- Spot-checked `robots` meta tag + canonical `<link>` on `/`, `/blog`,
  `/pricing`, `/wati-alternative` and every URL in the sitemap — all
  correct and self-referencing.

**Found and fixed — `/partner` was missing a canonical tag and was not
in the sitemap at all.** The page itself was already fixed for the Soft
404 issue on 27 Nov 2026 (commit `e414b88` — it used to fetch its
content client-side, which meant Googlebot sometimes indexed the
"Could not load" error state instead of the real page; now it's a
server component that renders real content immediately). That fix
never got two follow-ups done: `src/app/partner/layout.tsx` had no
`alternates.canonical`, and `/partner` was never added to the `PAGES`
array in `src/app/sitemap.ts`. Both fixed this pass — Search Console
had no sitemap hint for the one page that most needed to be
re-discovered after the Soft-404 fix.

**Checked for the same bug class elsewhere:** searched every
`src/app/**/page.tsx` for the pattern that caused the `/partner`
bug (`'use client'` + fetch-on-mount for the page's primary content).
Found it in `src/app/(dashboard)/**` pages (behind auth, already
`noindex`'d and `robots.txt`-disallowed — not at risk) and in
`src/app/join/[token]/page.tsx` (same client-fetch pattern, but `/join`
is deliberately `noindex`/disallowed too, so it can't produce a Soft
404 the way `/partner` did). No other public, indexable page uses this
pattern — nothing else to fix.

**No existing SEO report or dashboard was found anywhere in the repo**
before this file — this is the first one.

**Content shipped:** 3 new blog posts (see `src/lib/blog.ts` —
13 hand-coded posts total now), covering topics already queued in
`TODO.md`'s blog backlog:
- `/blog/click-to-whatsapp-ads-lead-tracking` — ties directly to the
  Send Purchase to Meta feature shipped the same day (see
  `project_wacrm_meta_capi_purchase_event` memory / `docs/FEATURES.md`).
- `/blog/whatsapp-ai-chatbot-no-code` — ties to the chatbot
  knowledge-base-from-URL/PDF feature shipped the same day.
- `/blog/whatsapp-business-app-vs-api` — the "expand into a full guide"
  item from `TODO.md`'s blog list, standalone from the existing
  `/whatsapp-crm-vs-whatsapp-business-app` comparison page (different
  angle: app vs API, not CRM vs app).

Each has its own cover image (`public/blog/<slug>/cover.svg` +
built `.webp`, same pipeline as every other post —
`node scripts/build-blog-images.mjs`), an `opengraph-image.tsx`, and is
automatically picked up by `/blog`, `sitemap.ts` and `relatedPosts()` —
no registration needed beyond the `BLOG_POSTS` entry.

**Not done in this pass — needs the account owner's own Google login,
can't be done from the codebase:**
- Request indexing for `/partner` and the 3 new posts in Search
  Console (Inspect URL → Request indexing).
- Resubmit `sitemap.xml` in Search Console so it re-crawls with the
  `/partner` entry and the new posts.
- Check the Coverage/Pages report for anything flagged beyond what
  this pass could check from outside (login-gated data Search Console
  doesn't expose over a public request).

**Still open from `TODO.md`'s blog backlog (9 of 12 original topics,
titles unchanged from there):**
WhatsApp Business API pricing in India (2026); How to send bulk
WhatsApp messages in India without getting banned; How to get the
WhatsApp green tick (blue tick) in India; COD order confirmation on
WhatsApp to cut RTO; 20 WhatsApp marketing templates that get approved;
Click-to-WhatsApp ads: working Meta ad leads — *partially covered by
the new ad-tracking post, but there's room for a separate "working Meta
ad leads" angle focused on lead handling rather than attribution*;
WhatsApp CRM for real estate; WhatsApp for coaching institutes;
Abandoned cart recovery on WhatsApp; DPDP Act and WhatsApp marketing.

## 12 Dec 2026 — code-level responsiveness audit + 3 more blog posts

**Responsiveness/UI-UX pass (full project, code-level — not visual):**
the session's browser `resize_window` tool was confirmed not to actually
change the rendered viewport (`window.innerWidth` stayed at 1150px
regardless of the requested size), so this pass was a grep/read audit of
every shared layout component instead of visual device testing — flagged
to the account owner as a real limitation, not silent confidence.
Most of the app was already solid (Sidebar's mobile drawer, PageHero,
RangePicker, the base Dialog, the Settings grid, and Inbox's 3-pane chat
layout — which already carries a documented fix reference, issue #165,
for exactly this bug class). Two real issues found and fixed:
- `src/app/blog/shopify-whatsapp-order-notifications/page.tsx` — a plain
  `<table>` with no scroll wrapper, overflowing on narrow screens. Wrapped
  in `overflow-x-auto`.
- `src/app/globals.css` — added a global `overflow-x: clip` on `html` as
  a safety net against page-wide horizontal scroll (picked `clip` over
  `hidden` because `hidden` on `html`/`body` is documented to break
  `position: sticky` for descendants in some browsers).

Mobile usability is one of Google's ranking signals, so this doubles as
an SEO fix, not just a cosmetic one.

**Content shipped:** 3 more blog posts from the backlog above (10 of 13
hand-coded posts now have real content covering the original 12-topic
list, minus "20 WhatsApp marketing templates" and "bulk WhatsApp
messages without getting banned," which are still open):
- `/blog/whatsapp-abandoned-cart-recovery` — describes the real,
  already-shipped in-chat Razorpay cart-recovery feature (live stock
  check, no Shopify-checkout redirect) built earlier this session.
- `/blog/cod-order-confirmation-whatsapp-rto` — describes the real
  Confirm/Cancel COD order-confirmation flow and the optional
  balance-due Razorpay link for partial upfront payment.
- `/blog/whatsapp-business-api-pricing-india` — a standalone pricing
  reference (Meta's per-message charge vs. the BSP/CRM platform fee),
  cross-linked with the existing `whatsapp-service-message-pricing-2026`
  post rather than duplicating it.

Same pipeline as every prior post: `BLOG_POSTS` entry in
`src/lib/blog.ts`, `page.tsx` + `opengraph-image.tsx` per slug,
`cover.svg` + built `.webp` via `node scripts/build-blog-images.mjs`.
Verified clean: `tsc --noEmit`, `eslint` on the new files, full
`vitest run` (1710 tests passed), and `npm run build` (all 3 new routes
built as static `○` pages with no errors).

**Not done in this pass — needs the account owner's own Google login:**
- Request indexing for the 3 new posts in Search Console.
- Resubmit `sitemap.xml` so it re-crawls with the new posts (they're
  already in `sitemap.xml` automatically via `BLOG_POSTS` — no code
  change needed, just a re-crawl request).

**Still open from the original backlog:** How to send bulk WhatsApp
messages in India without getting banned; 20 WhatsApp marketing
templates that get approved; How to get the WhatsApp green tick in
India (needs a distinct angle from the existing
`whatsapp-business-api-verification-guide` post); Click-to-WhatsApp ads:
working Meta ad leads (lead-handling angle, distinct from the existing
attribution-focused post); WhatsApp CRM for real estate; WhatsApp for
coaching institutes; DPDP Act and WhatsApp marketing.
