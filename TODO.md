# TODO

> **FEATURE FREEZE (decided 17 Oct 2026): no new features until we have paying/active customers.**
> The product already has far more than a first customer needs. Until then the work is only:
> finish the owner to-dos in [docs/ADMIN.md](./docs/ADMIN.md), test what exists on the live site,
> fix bugs, and get customers. New feature ideas below stay parked. Revisit when customers ask for them.


Gap list from the product review of 2026-10-13. Item numbers match that
review. #4 (opt-out / STOP handling) is done — see migration 036 and
`src/lib/contacts/opt-out.ts`.

## 🔴 Do first — the website promises these

- [ ] **#1 Billing — payment gateway. DECIDED 17 Oct 2026: NOT NOW, do not ask about it.** Plans are activated by hand after UPI / bank transfer until the owner decides otherwise. **NOT DONE (checked 2026-10-17).** Razorpay *payment links inside chats* shipped for customers, but Repeat Grow's own plan billing is still manual. Plans, Settings → Plan & billing
      and manual activation from /admin are done (migration 041); "Choose"
      opens WhatsApp/email to support and plans are activated by hand
      after UPI / bank transfer. Still to do: a gateway (Razorpay
      subscriptions: checkout, renewals, invoices, failed payments) and
      GST invoices once GST-registered.
- [x] **#2 Enforce plan limits.** Done (migration 041): database
      triggers enforce contacts (dashboard adds/imports), broadcasts per
      month, automations + flows, custom fields and team members, with
      usage meters in Settings → Plan & billing.
- [x] **#3 Free trial.** Done (migration 041): 7-day trial with Growth
      limits for new accounts (existing accounts got 14 days), a banner
      with days left, then read-only (sending paused). Follow-up: email
      reminders before the trial ends.
- [x] **#5 Background jobs (cron).** Done 2026-10-13:
      `AUTOMATION_CRON_SECRET` is set and Hostinger runs
      `/api/automations/cron` and `/api/flows/cron` every minute with the
      `x-cron-secret` header (both verified returning 200). Documented
      in the README ("Background jobs (cron)").

## 🔴 Important — WhatsApp platform (from Meta docs review, 2026-10-13)

- [ ] **#36 Save incoming media.** Inbound photos, voice notes and
      documents are proxied from Meta by media ID at view time
      (`src/app/api/whatsapp/media/[mediaId]/route.ts`), but Meta
      expires media IDs after 7 days (since Oct 2025), so older
      attachments stop loading. Download each file to Supabase Storage
      when the webhook receives it and store that URL instead.
- [x] **#37 WhatsApp Flows (native forms).** Shipped as WhatsApp forms
      (migration 052): builder, send from chat, answers saved to
      contacts. Follow-ups: send from automations, multi-screen flows,
      data endpoints.
- [x] **#38 Carousels.** Media-card carousel templates shipped (migration
      051) — builder, broadcasts, inbox, automations. Product-card
      carousels (from a catalog) come with #40.
- [x] **#39 Number quality & messaging-limit alerts.** Shipped (migration 049, Settings → WhatsApp → Number health). Handle
      `phone_number_quality_update` / `account_update` limit changes,
      show the number's quality rating and daily limit in Settings, and
      warn the owner (email / in-app) before Meta restricts sending.
- [x] **#40 Catalog, orders and payments (India).** Shipped (migration 053): WhatsApp Pay order_details + payment webhooks, UPI-ID orders, catalog / product sharing, catalog cart orders, order status updates.
      Follow-ups: multi-product messages, order-details templates (pay
      outside the 24-hour window), creating a deal from an order.
- [x] **#41 WhatsApp voice calls (Calling API).** Shipped: customers
      call the business number and agents answer in the browser
      (WebRTC), agents call customers, call-permission requests, recent
      calls in the contact panel (README → WhatsApp calling).
- [ ] **#41b Calling follow-ups.** Voicemail when nobody answers, call
      hours, a TURN server for strict networks, and call events inline
      in the chat thread.
      - [ ] Call permission conversion (raised 2 Dec 2026): customers often
        don't notice/act on the `call_permission_request` message — this
        can't be skipped (Meta's own Calling API blocks the call server-side
        without it; consent collected elsewhere, e.g. at Shopify checkout,
        doesn't substitute). What's actually controllable: better request
        wording than the current generic `DEFAULT_PERMISSION_TEXT`
        (`lib/whatsapp/calling.ts`), and having the agent/AI prime the
        customer in normal chat right before sending it. An automatic
        reminder resend (when Meta's own rate limit allows another request)
        was scoped but not built — would need a new `contacts` column to
        track when we last asked, since permission status today is only
        ever read live from Meta, nothing is stored locally.
- [x] **#41c Call a lead in one click** (2026-10-19). Call button on
      the Contacts list, the contact panel and pipeline deal cards; it
      opens the lead's chat if they have none (`contact_id` on
      GET /api/whatsapp/calls/permission).
- [x] **#41d AI voice agent for outbound calls** (2026-10-19, freeze
      lifted for this). Runs in the agent's browser (no VPS): WebRTC
      with Meta ↔ Gemini Live, AI call button, take over, call script in
      Settings → AI chatbot (README → AI calls). Only for contacts who
      gave call permission.
- [ ] **#41e AI calls: test live.** Run migration 080, then place a real
      AI call: greeting, Hindi switch, interruptions, take over, hang-up,
      AI notes. Check the Gemini Live model id and voice names still work.
      AI on incoming calls added 2026-10-20 (migration 081, browser tab
      must be open). Later: run the agent server-side (VPS) so no tab
      needs to stay open, bulk AI call campaigns.
- [ ] **#42 Usernames / BSUID follow-ups.** Core support shipped
      (migration 038: contacts store `whatsapp_user_id`; sends fall back
      to the BSUID via `recipient`). Still to do: broadcasts to
      username-only contacts (broadcasts are phone-only today), handle
      the `user_id_update` webhook when a BSUID changes, show the
      username in the public API contact serializer, and support
      parent BSUIDs if the portfolio is enrolled.
- [x] **#43 Read receipts & typing indicator.** Done 2026-10-24 (`/api/whatsapp/read`; web inbox and AI chatbot; not yet in the mobile app). Mark inbound messages
      read when an agent opens the conversation and show "typing…"
      while an agent or the chatbot composes a reply.
- [x] **#44 Shared contacts & order messages in the inbox.** Done 2026-10-24 (contact cards shown as text; Meta `unsupported` messages explained). Render
      inbound `contacts` (vCards) and `order` messages instead of
      "[Unsupported message type]".

## 🟠 Customer-facing gaps

- [x] **#33 Google users can't set a password.** Done: the form offers
      "Set password" for Google-only accounts. Was: The Settings password
      form re-authenticates with the current password
      (`src/components/settings/password-form.tsx`); Google sign-ups
      have none. Let them set a first password without it.
- [x] **#34 Edit business details in Settings.** Done: owner-only
      Business details card under Settings → Your profile. Was: Mobile number, nature
      of business, and team size can only be entered at signup or on
      `/onboarding`; owners can't change them afterwards.
- [ ] **#35 Google consent screen branding.** Google shows
      "continue to <project-ref>.supabase.co". A Supabase custom auth
      domain would show repeatgrow.com instead.

- [x] **#6 Saved replies.** Done (migration 042): type "/" in the inbox;
      managed in Settings → Saved replies; {{name}}, {{full_name}},
      {{agent}} variables.
- [x] **#7 Scheduled broadcasts.** Done (migration 043): "Schedule for
      later" in the wizard; the server cron sends in batches; cancel from
      the broadcast page.
- [x] **#47 Trial-ending reminders.** Shipped as emails (migration 050); WhatsApp reminders could follow. WhatsApp and/or
      email to the owner 2 days before, on the last day, and 1 day after
      the trial ends, with a "Choose a plan" link.
- [ ] **#8 Notifications agents can't miss:** browser notifications +
      sound for new messages are done (2026-10-16, MessageNotifier).
      Overdue replies done (2026-11-09, migration 098): inbox **Overdue**
      filter that also fetches waiting chats from unloaded pages, opt-in
      **repeat reminders** (up to 3 per wait, admins told from the second,
      business-hours aware), **Reports → Overdue replies**, and the
      overdue count in the daily summary email. Still to do:
      - an email digest of the chats nobody answered. The daily summary
        carries only the count. It has to be a throttled digest, not one
        email per breach: SMTP is Google Workspace (~2,000 recipients/day),
        which per-breach mail would burn through.
      - mobile push on overdue — `src/lib/push/expo.ts` only fires for new
        messages.
      - Slack / Discord / Telegram on the *repeats*. The first breach
        already fires `sla_breach`; a repeat needs a new `ALERT_EVENTS`
        entry plus the alerts settings UI.
      - per-occurrence history. `conversation_sla` keeps one row per
        conversation, so a new wait overwrites the previous one and
        Reports can only count chats, not how many times each went
        overdue. A `conversation_sla_events` ledger would fix it.
- [x] **#9 Contact export.** Done: Export on the Contacts page (CSV
      with tags and custom fields, formula-safe).
- [ ] **#10 Multiple WhatsApp numbers per account.** `whatsapp_config` is
      UNIQUE(account_id) (migration 017). Needs number selection in inbox,
      broadcasts, flows, automations, chatbot and the API.
- [x] **#11 Catalog, orders and payments** — moved to the WhatsApp
      platform section above (#40).
- [x] **#12 Conversation cost tracking:** Done 2026-10-24 as the **WhatsApp spend** page (`/whatsapp-spend`, admins): Meta spend by day and category, payment method / payment problems, account health, messages sent / delivered / read / failed and failure reasons. Cost per broadcast added (migration 086). Was: show Meta's per-conversation
      charges (from the `pricing` object in status webhooks) per account,
      per broadcast and per month.
- [ ] **#13 Cap AI usage per account.** Every chatbot reply and AI
      template is a paid Gemini call on our key; only a 30-replies/hour
      per-conversation cap exists. Add monthly per-account quotas tied to
      plans (#2), usage counters, and a clear message when exceeded.

## 🟡 Reliability and scaling

- [x] **#14 Broadcast queue.** Done 2026-10-24 (migration 085): every broadcast (Send now, scheduled, API) is stored and sent by the server in leased batches that resume on the next cron run; temporary Meta errors are retried (1 / 5 / 15 min). Was: Sends run inside one request (`after()`,
      `maxDuration` 60s); ~1,000 recipients can time out and leave the
      broadcast stuck on "sending" (`src/app/api/v1/broadcasts/route.ts`).
      Move fan-out to a durable queue / cron drain with resume.
- [x] **#15 Webhook delivery retries** Done 2026-10-24 (migration 085): 6 tries (1 min … 6 h), log in `webhook_deliveries`, `GET /api/v1/webhooks/{id}/deliveries`. Was: with backoff and a delivery log
      (`src/lib/webhooks/deliver.ts` sends once today).
- [ ] **#16 Shared rate limiting.** `src/lib/rate-limit.ts` is in-memory
      per process; move to Redis/Upstash before running more than one
      instance.
- [x] **#17 Error monitoring.** Done: Sentry (`src/instrumentation*.ts`),
      off until `NEXT_PUBLIC_SENTRY_DSN` is set; set up alert rules in
      Sentry.
- [x] **#18 End-to-end tests** (Playwright) — public, auth and health tests in CI; signed-in smoke tests with E2E_EMAIL. for signup → connect WhatsApp
      → send → broadcast → template, run in CI.
- [x] **#19 Block dry-run in production.** Done 2026-10-24. Ignore
      `WHATSAPP_TEMPLATES_DRY_RUN` when `NODE_ENV=production` (it already
      stopped real templates reaching Meta once).
- [ ] **#20 OneDrive locks `.next`.** Exclude `.next` and `node_modules`
      from OneDrive sync, or move the project out of OneDrive.

## 🟡 Security and trust

- [ ] **#21 Two-factor login** (Supabase MFA / TOTP), optionally
      required by the owner for the whole team. *Built on 2026-10-17 and
      then removed at the owner's request; no 2FA code remains. Not
      planned unless asked again.*
- [x] **#22 Audit log.** Done 2026-10-17 (migration 070, Settings →
      Activity log): role changes, API keys, WhatsApp config, integration
      connects, ownership transfer, deletion requests, plan edits and
      bulk contact deletes. Gaps: some disconnect handlers log without an
      IP; rows are never pruned; contact merge is not logged yet.
- [ ] **#23 Enforce the CSP.** `next.config.mjs` ships it as
      report-only. Fix violations, then enforce (add partner redirect
      origins such as restrogrow.com to `form-action` for Connect).
- [x] **#25 Self-serve account & data deletion** — Settings → Your data (admin-approved deletion). (privacy law + our
      privacy policy).

### #24 Rename leftover `wacrm` identifiers to Repeat Grow

These still use the old `wacrm` name. They were left as-is because
renaming them breaks existing API keys and webhook integrations, so
each needs a backwards-compatible rollout.

- [x] **API key prefix** `wacrm_live_` → `RG-XXXX-XXXX-…`
      (`src/lib/api-keys/keys.ts`). Old `wacrm_live_` keys are rejected.
- [ ] **Webhook headers** `X-Wacrm-Event`, `X-Wacrm-Webhook-Id`,
      `X-Wacrm-Signature` → e.g. `X-RepeatGrow-*`
      (`src/lib/webhooks/deliver.ts`). Send both the old and new headers
      for a transition period, announce the change, then drop the old
      ones.
- [ ] **Browser storage keys** `wacrm.theme`, `wacrm.mode`,
      `wacrm.flowEditor.view`, `wacrm:inbox:contact-panel-open`,
      `wacrm.staleBuildReloadAt`. Renaming them resets users' saved
      preferences unless the old value is read once and migrated.
- [ ] **Package name** `whatsapp-crm` in `package.json` and the GitHub
      repo name `Restrogrow/wacrm` (cosmetic).
- [ ] After each rename, update the docs: `docs/public-api.md`,
      `/docs/api` (`src/app/docs/api/page.tsx`), and the OpenAPI spec
      (`src/lib/api/v1/openapi.ts`).

## 🟢 Growth

- [ ] **#26 Smarter AI:** chatbot creates leads/deals and tags
      customers automatically from a conversation. (Reply suggestions,
      lead scoring and chat summaries shipped; migration 074. Knowledge
      base from a website URL or PDF shipped 1 Dec 2026, migration 111 —
      see `docs/FEATURES.md#ai-suggestions-and-lead-score`. Not yet:
      suggestions on every inbound message, scores usable as segment /
      automation fields.)
- [ ] **#49 WhatsApp Ads, Tier 2 and 3** (brainstormed 2 Dec 2026 — Tier 1
      shipped same day, see CHANGELOG). Tier 1 built: leads/replies/paid-
      revenue/delivered funnel from data already captured.
      - [x] **Tier 2 — real ad spend/ROAS.** Shipped 2026-12-03 (migration
        114, `lib/whatsapp-ads/ad-spend.ts`): admin pastes a Meta ad
        account ID in Settings → WhatsApp, the funnel's "Ad spend" stage
        reads real spend via the Ads Insights API (read-only `ads_read`,
        not `ads_management`) and shows ROAS against our own revenue when
        currencies match. Works today in Development Mode for the app's
        own admins/testers; needs `ads_read` Advanced Access (App Review,
        with a real screencast of this feature) to work for other
        merchants' ad accounts at scale — not submitted yet.
      - [ ] **Tier 3 — AI-assisted.** Some of this doesn't need Tier 2:
        flag ads with low reply/conversion vs the account's own average
        (pure Tier 1 data), and group the existing lead-scoring output by
        ad source. "Wasted spend in ₹" specifically needs Tier 2's cost
        data. AI-written ad copy suggestions discussed, lower confidence
        value, not scoped further.
      - [ ] **Delivered stage, Shopify orders.** The funnel's Delivered
        count only reads `whatsapp_orders` today; a Shopify-synced order's
        fulfillment status isn't joined in — `shopify_events` is a
        webhook-delivery log keyed by phone/topic, not a per-contact order
        record, so there's no reliable join yet (see
        `lib/whatsapp-ads/queries.ts`).
      - [ ] **Payments, discussed alongside this:** unpaid-payment-link
        reminders (`payment_links` already tracks status, just needs a
        cron), AI drafting a payment request when it detects purchase
        intent + agreed price, dunning/escalating reminders for unpaid
        invoices, splitting a large amount into WhatsApp-sent installments.
        None started.
- [ ] **#32 Daily WhatsApp summary.** Email version done (migration
      044, Settings → Daily summary, owner picks on/off, hour, recipients).
      Still to do: the WhatsApp version. Original note: every day at 12 pm, send the
      business owner a WhatsApp message with the day's numbers: messages
      sent and received, new contacts, conversations opened / closed /
      pending, average first-response time, broadcasts sent (delivered,
      read, replied, failed), templates approved or rejected, chatbot
      replies and hand-offs, deals won and pipeline value, and opt-outs.
      Notes: run it from the existing every-minute cron (or a new
      `/api/reports/daily` cron route); per-account on/off, time and
      recipient number(s) in Settings; use the account's time zone
      (`CHATBOT_TIMEZONE` today); needs an approved UTILITY template
      because the owner may not have messaged the number in the last
      24 hours; record each send so it isn't sent twice in a day.
- [x] **#27 Analytics.** Done 2026-10-17 (migration 065, `/reports`):
      volume, delivery, response / resolution times, per-agent table,
      broadcasts, deals, orders, CSAT, CSV export. Some figures are
      approximate (no per-status timestamps); broadcast click / revenue
      tracking and an inbox → won-deal funnel are still open.
- [x] **#28 More ways in.** Done 2026-10-17: Click-to-WhatsApp ad
      attribution (migration 062), website chat widget and short links
      (migration 073), QR codes. Still open: Facebook Lead Ads (needs Meta
      app review).
- [ ] **#29 Integrations.** Shipped: Shopify (#45), WooCommerce,
      Razorpay payment links in chat, Shiprocket, Cal.com, Google Sheets,
      Calendly, **inbound webhooks** (Zapier / Make / n8n / Google Forms /
      Typeform can call them) and Slack / Discord / Telegram alerts.
      Still open: Cashfree, Wix, Dukaan, BigCommerce, Google Calendar,
      Zoom / Google Meet, and native Zapier / Make / Pabbly apps. Plan and
      keys: `docs/INTEGRATIONS.md`.
- [ ] **#46 Calendly follow-ups.** Token integration shipped (Settings
      → Calendly, migration 040); Cal.com shipped 2026-10-17 (migration
      072). Next: Google Calendar reminders, one-click Calendly OAuth,
      organization-wide subscriptions for team accounts, and configurable
      reminder times.
- [ ] **#45 Shopify follow-ups.** Core integration shipped (Settings →
      Shopify, migration 039); "COD out for delivery" event and a
      Razorpay payment link for the COD balance shipped 26 Nov 2026
      (migrations 104, 105 — see `docs/FEATURES.md#shopify`); the
      "Product link" variable for abandoned carts shipped the same day
      (migration 107). `write_orders` is deployed and live. App Store
      submission is in review (reference 144779; reviewer's test-account
      login fixed and resubmitted). A second, Custom-distribution app
      ("Repeat Grow Fast Onboarding") now lets the team onboard a new
      merchant over OAuth in under a minute during the review wait,
      instead of the 30-minute manual webhook setup — see
      `shopify/README.md#fast-onboarding-custom-app`. Still open: write
      COD "Confirm / Cancel" replies back to Shopify (tag or cancel the
      order — `write_orders` covers it), uninstall the app via the Admin
      API on Disconnect, support more than one store per account, refund
      messages (`refunds/create`), chatbot product cards for
      OAuth/Admin-API-connected stores (currently public-sync only, see
      migration 109), and ready-made template suggestions per event.
- [ ] **#30 Hindi interface and a mobile app** (or installable PWA with
      push notifications).
- [ ] **#31 Marketing:** submit the directory listings (G2, Capterra,
      Trustpilot, Product Hunt, …) and add their pricing once final; add
      screenshots and short videos to the Help Center.

## 🔵 SEO and content plan (added 2026-10-16)

Done so far: `/demo` page, comparison pages (WATI / Interakt / AiSensy),
GA4 (`G-L56ZRQGJ67`), AI crawler rules, `llms.txt`, FAQ schema, short
titles and descriptions, LinkedIn + Trustpilot in `sameAs` and footer.
Technical audit + indexing fixes done 1 Dec 2026 — see
[`docs/SEO_REPORT.md`](./docs/SEO_REPORT.md) (`/partner` was missing a
canonical tag and wasn't in the sitemap; both fixed). Submitting the
sitemap and requesting indexing in Search Console still needs the
account owner's own Google login — not done here.

### Blog posts, one a week (answer first, a table, an FAQ, link to /demo)
- [x] **WhatsApp Business API pricing in India (2026)** — shipped 12 Dec
      2026, `/blog/whatsapp-business-api-pricing-india`. Deliberately
      doesn't quote a specific rupee rate (same call as the existing
      `whatsapp-service-message-pricing-2026` post) — points to Meta's
      own rate card instead, since third-party figures disagree and go
      stale. Does cover the 1 Oct 2026 change (service replies no longer
      free) consistently with that sibling post.
- [ ] **How to send bulk WhatsApp messages in India without getting banned.**
- [ ] **How to get the WhatsApp green tick (blue tick) in India.**
- [x] **WhatsApp Business app vs WhatsApp Business API** — shipped 1 Dec
      2026, `/blog/whatsapp-business-app-vs-api`.
- [x] **COD order confirmation on WhatsApp to cut RTO** (Shopify stores) —
      shipped 12 Dec 2026, `/blog/cod-order-confirmation-whatsapp-rto`.
- [ ] **20 WhatsApp marketing templates that get approved** (India examples).
- [x] **WhatsApp chatbot for business without code** — shipped 1 Dec
      2026, `/blog/whatsapp-ai-chatbot-no-code` (covers the knowledge
      base from URL/PDF, shipped the same day).
- [x] **Click-to-WhatsApp ads: working Meta ad leads in a WhatsApp CRM** —
      shipped 1 Dec 2026 as `/blog/click-to-whatsapp-ads-lead-tracking`,
      focused on attribution (ties to Send Purchase to Meta, shipped the
      same day). A separate post on lead *handling* (not just tracking)
      is still open if that angle is wanted.
- [ ] **WhatsApp CRM for real estate: site-visit follow-ups.**
- [ ] **WhatsApp for coaching institutes: admissions, fees, parent updates.**
- [x] **Abandoned cart recovery on WhatsApp for Indian stores** — shipped
      12 Dec 2026, `/blog/whatsapp-abandoned-cart-recovery` (describes the
      real in-chat Razorpay cart-recovery feature, built the same day
      this session).
- [ ] **DPDP Act and WhatsApp marketing: consent rules.**

### Bigger pieces
- [ ] **WhatsApp API pricing calculator** page (`/whatsapp-api-pricing-calculator`).
- [ ] **"Best WhatsApp Business API providers in India"** roundup (fair, includes us).
- [ ] Refresh `src/lib/compare.ts` competitor prices every quarter
      (update `PRICES_CHECKED`).
- [ ] Add `AggregateRating` schema once there are real Trustpilot reviews.
- [ ] Founder name/photo, real customer quotes and usage numbers on
      `/about` and the home page (never invented).

### Owner tasks (not code)
- [ ] Test the demo form end to end: row in `demo_requests`, email to
      sales@, shows in `/admin`.
- [ ] GA4: mark `generate_lead` as a key event; check Realtime works.
- [ ] Search Console: request indexing for the 4 comparison pages and the
      blog posts; resubmit the sitemap; check Queries after 4–6 weeks.
- [ ] Get 5–10 Trustpilot reviews from real customers.
- [ ] Complete the LinkedIn page and post weekly (share each blog post).
- [ ] Directory listings with backlinks (G2, Capterra, SaaSworthy,
      Product Hunt, Indian startup directories).
- [ ] Optional: Google Keyword Planner volumes for the blog list above.

## 🔵 Security leftovers (after the 2026-10-16 audit)

All confirmed audit findings are fixed (migration 055, role guards, SSRF,
media proxy, webhook block). Still open, lower risk:
- [ ] Enforce the CSP (now report-only) after testing every page.
- [x] Rate limits keyed on the leftmost `X-Forwarded-For` (spoofable):
      fixed 2026-10-17, they now use `cf-connecting-ip`, `x-real-ip` or
      the last `x-forwarded-for` entry. **Verify on production** that
      Hostinger's proxy puts the visitor last (submit the demo form twice
      from a normal browser; it must not be throttled for everyone).
- [ ] Shared rate-limit store (Redis/Upstash) if we run more than one instance.
- [ ] Optional recipient cap on dashboard broadcasts.
- [ ] Dev-only npm advisories (shadcn CLI, eslint-config-next): upgrade
      when non-breaking versions ship.
- [ ] Clear the 26 React lint warnings (set-state-in-effect, memoization).
- [ ] Click through the main app screens in a browser to find UI bugs.
- [ ] External penetration test before scaling paid customers.

## 🟣 Feature backlog (competitor gap review, 2026-10-16)

Picked from the review against WATI, Interakt and AiSensy. Items that
already have an entry above are linked by number.

- [ ] **Online payment + auto-renewal for our plans** (Razorpay
      subscriptions, GST invoices; monthly / quarterly / yearly). See #1.
- [ ] **Mobile app or installable PWA with push notifications.** See #30.
- [x] **AI conversation summary:** (done 2026-10-16, sparkles icon in the chat header) one-click summary of a chat for the
      agent who picks it up (uses the existing Gemini setup).
- [x] **Auto-translate chats** (done 2026-10-16: message → English, reply → 14 languages) both ways (Hindi, Tamil, Marathi, etc.):
      agent writes in English, customer gets their language.
- [x] **Broadcast failed-message auto-retry** (done 2026-10-24 with #14: temporary errors only; the reason stays on the recipient row).
- [x] **Saved audience segments** (done 2026-10-17, migration 068; usable as
      a broadcast audience).
- [x] **Agent performance reports + downloadable reports** (done 2026-10-17,
      `/reports`; per-agent numbers are accurate for assigned chats; messages
      sent before 2026-10-17 have no sender recorded). See #27.
- [x] **Customer satisfaction rating** after a chat is closed (done
      2026-10-17, migration 069; 3 levels: Great / Okay / Bad, because Meta
      allows three reply buttons).
- [x] **QR code + wa.me link generator** (done 2026-10-16, Settings → QR & WhatsApp link) with a pre-filled message, for
      shops, flyers and packaging (Settings → Growth tools).
- [ ] **Partner / marketplace listings** (2026-10-23):
      - [x] Shiprocket App Store developer program: request submitted
            2026-10-23 by the owner. Wait for their team to reach out,
            then follow their developer-portal onboarding and review.
      - [ ] **Shopify App Store listing** ("Repeat Grow" public app,
            Partners org 5251572): automated technical checks (auth,
            redirect, compliance webhooks, HMAC, TLS) passed and
            submitted for human review 2026-12-04. ⚠️ Submitted while
            production was mid-outage (Supabase egress quota block,
            see `docs/FEATURES.md`/CHANGELOG) — if the reviewer tests
            install during that window, this submission may get
            rejected and need resubmitting once the Supabase Pro
            upgrade is confirmed live. Reviewer responds by email to
            teamrepeatgrow@gmail.com.
      - [ ] Pabbly Connect "Integrate Your App" (pabbly.com footer →
            Integrations): ask to be added; we have the REST API, signed
            webhooks and inbound webhooks.
      - [x] Razorpay webhook auto-setup shipped 2026-11-29 (migration
            108, see `docs/FEATURES.md#razorpay-payment-links`) — no
            more manual dashboard paste when a merchant connects.
      - [x] **Abandoned-cart recovery: in-chat Razorpay payment + live
            stock check** shipped 2026-12-04 (migration 115,
            `lib/shopify/balance-payment.ts`). Mapping an
            `abandoned_checkout` step's URL button to the existing
            "Razorpay payment link" variable now works for a cart (not
            just an order balance) — customer pays the cart total right
            in WhatsApp, no redirect to Shopify checkout. Skipped if
            every line item has since sold out (checked live against
            the account's synced catalog, not the frozen enqueue-time
            snapshot). The "complete purchase inline, in the Flows
            builder" version from the original brainstorm was scoped
            down to this — Flows has no Shopify-event trigger today, so
            that would have meant rebuilding the trigger system; this
            delivers the same customer-facing outcome on the existing,
            already-firing Shopify event pipeline instead. Migration
            115 applied in prod 2026-12-10.
      - [x] **Scheduled-message send throttle** shipped 2026-12-10
            (`fd74d70`, `lib/shopify/schedule.ts`): a 200ms gap between
            dispatches in `processDueShopifyMessages`, so a high-volume
            abandoned-cart sequence (or any Shopify event with many due
            steps in one cron tick) doesn't fire Graph API calls fast
            enough to hit Meta's per-second rate limit (error 130429) —
            a different thing from the 24h messaging-limit quota
            (already paced in `messaging-limit.ts`), which this doesn't
            touch. Found live on Mom Purfumes: 487 of 1,663 failed sends
            in 7 days were 130429s, all from a continuously-running
            cart-recovery sequence.
      - [x] **Same throttle, everywhere else it was missing** shipped
            2026-12-10 (`ebb344c`): reviewed every cron-driven bulk-send
            loop for the same bug — `lib/journeys/process.ts` (100ms
            gap), `lib/scheduled-messages/process.ts` (150ms), and
            `lib/whatsapp/billing-hold-process.ts`'s held-message
            release after a billing hold clears (200ms, since that one
            can flush up to 60 messages for the exact account that was
            just struggling). `lib/broadcasts/scheduled.ts` was checked
            too and deliberately left alone — its `CONCURRENCY = 10`
            chunking already has a documented rationale against Meta's
            throughput ceiling, unlike the other three.
      - [ ] **Mom Purfumes: inbound webhook not firing** (found 2026-12-11,
            separate bug from the rate-limit one above). Two real
            customer-sent WhatsApp messages to +91 78275 38356 (WABA
            2211725406420699) double-ticked (delivered to Meta) but
            never reached our `/api/whatsapp/webhook` — verified it's
            not our bug: app's webhook subscription is active with
            `messages` field + correct callback URL, the WABA is
            correctly subscribed to our app, and a manually
            HMAC-signed synthetic payload sent straight to our own
            endpoint processed end-to-end (contact + message created,
            AI bot replied) in under 10 seconds. Meta Direct Support
            ticket filed 2026-12-11 ("WhatsApp inbound webhook not
            delivering") with both real-test time windows (05:13–05:18
            and 05:24–05:30 UTC) — waiting on their reply. Nothing to
            fix in our code unless Meta's answer says otherwise.
      - [ ] Full Razorpay OAuth "Connect" (so a merchant links their
            account without ever pasting a key) needs Razorpay
            **Technology Partner** approval — partner-type-switch request
            submitted 2026-12-02 via Partner dashboard ("Application
            Received", CRM + Manage Platform, phone +917878713705,
            repeatgrow.com). Razorpay's sales team reviews and may reach
            out; can take ~2–3 weeks. Once approved, build the OAuth
            Connect flow itself (task #10 in the app — separate from this
            approval).
- [ ] **WooCommerce plugin on WordPress.org** (sales idea, 2026-10-23).
      **Built 2026-10-24:** one-click connect (wc-auth + automatic
      webhooks) in Repeat Grow and in the plugin
      (`integrations/woocommerce-plugin/`, zip at
      `/downloads/repeat-grow-for-woocommerce.zip`). Still open (owner):
      test on a real https store, WordPress.org account + submission
      (steps in the plugin README), screenshots and banner.
      Owner steps, in order:
      1. Test: upload the zip on an https WooCommerce site (Plugins → Add
         New → Upload), WooCommerce → Repeat Grow → Connect → Approve,
         check "Connected" in Repeat Grow and send a test order.
      2. Register at login.wordpress.org/register, username `repeatgrow`
         (if taken, update `Contributors:` in `readme.txt`), email
         support@repeatgrow.com, turn on two-factor.
      3. Submit the zip at wordpress.org/plugins/developers/add/ (keep the
         slug `repeat-grow-for-woocommerce`).
      4. Review takes 1–4 weeks; paste reviewer emails to Claude for fixes.
         After approval: SVN upload of code, icon, banner, screenshots.
- [ ] **Zapier, Make, Pabbly** native connectors. Inbound webhooks and
      Google Sheets shipped (migrations 071, 059). See #29.
- [x] **WooCommerce integration** (done 2026-10-17, migration 063; no
      abandoned-cart event because WooCommerce has none). See #29.
- [x] **Drip sequences screen** (done 2026-10-17 as **Journeys**,
      migration 075: date-based, drip and win-back).
- [ ] **Conversation cost tracking:** Meta's per-message fees per chat
      and per campaign. See #12.
- [ ] **Instagram DM and Facebook Messenger** in the same shared inbox.

## 🚀 Big AI features (picked 2026-10-16)

- [x] **AI call notes** (done 2026-10-16): record a call (opt-in per call),
      AI writes summary, to-dos and follow-up into the contact's notes.
- [ ] **AI Sales Agent:** qualifies leads, answers in the customer's
      language, recommends catalog products, sends the order with UPI /
      WhatsApp Pay, chases unpaid orders, hands hot leads to a human with
      a summary. Builds on the chatbot, catalog, orders and summary.
- [x] **Voice-note AI** (done 2026-10-16): transcribe, translate, summarise
      and suggest a reply under customer voice notes, kept on the message.
      Still to do: let the chatbot answer voice notes, auto-transcribe, and
      #36 (save incoming media) so audio older than 7 days can be replayed.
- [ ] **Win-back radar** (the basic win-back message exists in Journeys,
      migration 075; the scoring part is not built): score customers (likely to buy again, about to
      churn, gone quiet) from chats, orders and Shopify, then send each
      group a personalised WhatsApp written by AI from their history.
- [ ] **Business brain:** owner asks questions about their chats and data
      ("which product do people complain about most?") and gets answers
      with numbers and links to chats.
- [ ] **AI catalog stylist:** customer sends a photo or a need ("red kurta
      under ₹1,500"), AI finds matching catalog products and sends them as a
      carousel with Buy now and in-chat payment.

## 🧱 Not built yet (known gaps after the 2026-10-17 release)

Security and abuse
- [ ] **Captcha (Cloudflare Turnstile)** on signup, login and forgot
      password. Needs the site key, then widget wiring, deploy, and only
      then enabling it in Supabase (enabling it first locks everyone out).
- [ ] **Monthly broadcast cap on the direct send API**
      (`/api/whatsapp/broadcast` only caps one request at 1,000 recipients;
      the plan's monthly broadcast count is enforced in the dashboard path).
- [ ] **Daily caps on invite emails and trial-account sends** (trial users
      can send up to 30 invitation emails a minute through our SMTP).
- [ ] **Suspend-account button** for confirmed abusers on
      `/admin/accounts/[id]`.
- [ ] **Enforce the CSP** (report-only today; also replace
      `unsafe-inline` / `unsafe-eval` with nonces later).
- [ ] **Hide the encrypted WhatsApp token column from viewers**
      (`whatsapp_config_select` lets any member read the ciphertext).
- [ ] **DNS-rebinding guard for outbound webhooks** (resolve once and pin
      the IP, or use an egress proxy).
- [ ] **Exposed database helper functions:** `_bcast_bump`,
      `recompute_broadcast_counts`, `account_effective_plan` are callable by
      signed-in users; revoke after a staging test (some run inside
      triggers).
- [ ] **Validate `ENCRYPTION_KEY` length at startup** and retire the legacy
      AES-CBC read path.

Product
- [ ] **Un-tagging in inbox bulk actions** (bulk tag only adds).
- [ ] **Mention notification preferences** (mentions can't be switched off
      per person yet).
- [ ] **Media and templates in scheduled messages** (text only today).
- [ ] **Facebook Lead Ads** into contacts (needs Meta app review).
      Owner liked this as a sales feature (2026-10-23), parked for later:
      lead fills a Facebook/Instagram form → instant WhatsApp message →
      contact in the pipeline. Pitch for real-estate and coaching pages.
- [ ] **Instagram DM and Messenger** in the shared inbox (needs Meta app
      review).
- [ ] **Per-account time zone setting** (scheduled messages use the
      browser's time zone; business hours and journeys have their own).
- [ ] **Hindi / regional-language interface** and the installable PWA
      (see #30).
- [ ] **Retry for failed team alerts** (Slack / Discord / Telegram) and a
      retry log for failed broadcast sends.
- [x] **Responsiveness audit** (2026-12-11): checked every major shared
      layout piece for mobile-overflow bugs — Inbox's 3-pane chat
      (already fixed once before, issue #165), Sidebar's mobile drawer,
      Settings' sidebar+content grid, PageHero, RangePicker, the Dialog
      base component, every `<table>` in the app, and the public
      landing/pricing page's CSS grids. All already correctly
      responsive except one real bug: a blog post table
      (`shopify-whatsapp-order-notifications`) had no
      `overflow-x-auto` wrapper — fixed. Also added a global
      `overflow-x: clip` safety net on `<html>` (not `hidden`, which
      breaks `position: sticky` in some browsers) so a future one-off
      miss clips instead of causing page-wide horizontal scroll.
      Couldn't visually test narrow viewports in this session's browser
      tool — its window-resize doesn't actually change the page's
      rendered viewport (confirmed via `window.innerWidth`) — so this
      was a code-level audit, not a screenshot-verified one.
