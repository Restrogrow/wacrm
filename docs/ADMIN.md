# Repeat Grow — Admin handbook

**Private. For the people who run the platform.** This is the single page to read when you have forgotten how
something is set up. It lists every mailbox, service, secret *name*, cron job, email and open task.
Day-to-day monitoring and incident steps live in [OPERATIONS.md](./OPERATIONS.md); product features are in the
[README](../README.md), and a feature-by-feature guide (where it is, how to set it up, who can use it) is in
[FEATURES.md](./FEATURES.md).

> **No secret values are written here** (passwords, API keys, app passwords). They live in the hosting panel,
> `.env.local`, or the password manager. This file only says *where* each one lives.

**Billing decision (17 Oct 2026): the plan-billing payment gateway (Razorpay subscriptions) is deliberately NOT being set up now.** Paid plans are activated by hand from /admin after UPI or bank transfer. Do not treat it as a missing task; it comes back only when the owner says so.

**Project status: feature freeze (decided 17 Oct 2026).** No new features until there are customers. The only open
work is the owner to-do list below, testing the live site and fixing bugs. Parked ideas are in
[TODO.md](../TODO.md).

Last reviewed: **17 Oct 2026** (after the blog, security, catalog, reports, journeys and integrations release).

---

## ⚠️ Important to-do (do these first)

Updated 23 Oct 2026. Tick them off and delete the line once done.

- [x] **0. Give the WhatsApp system user access to the catalog.** (done and tested by the owner 26 Oct 2026) Fetch / Sync with Meta fails until then. Meta
  Business Settings → System users → **sujay** → Assign assets → Catalogues → **Catalogue_Products** → Manage
  catalogue (full control) → Save. If the error stays, generate a new token for sujay with `catalog_management`
  (plus `whatsapp_business_management`, `whatsapp_business_messaging`) and save it in Settings → WhatsApp. Then
  have the test agent rerun catalog steps 3–6 and 8–9.

**Already done (17 Oct 2026):** the green redesign is on `main`; database migrations `059` to `080` are applied (078 to 080 on 20 Oct) to
production and checked against the live database; the blog, security fixes, catalog, reports, journeys, business
hours / SLA, notes and mentions, segments, scheduled messages, CSAT, audit log, WooCommerce, Razorpay links,
Shiprocket, Cal.com, inbound webhooks and alerts, website widget, short links and AI suggestions are all pushed.
Nothing new has been tried against the real services yet, so click through the new screens after the deploy and
report anything that looks wrong.

- [ ] **0b. Switch Hostinger to Node.js 22.** hPanel → repeatgrow.com → Node.js → version **22** → redeploy. The
  build runs on Node 20, but `@supabase/supabase-js` 2.117+ needs Node 22 or newer (`EBADENGINE` warnings in every
  build log since Oct 2026). It works today; a later Supabase update could break auth or database calls on Node 20.
  After switching, check the build log and `/api/health`.
- [ ] **1. Set the environment variables in Hostinger hPanel, then redeploy.**
  - Demo login: `DEMO_LOGIN_EMAIL` (the demo workspace **admin**, e.g. `support.repeatgrow+anjali@gmail.com`) and
    `DEMO_LOGIN_PASSWORD` (that account's current password, which you set in Supabase; the old `.env.demo-login` file was deleted). Without them, typing
    `demo` / `demo` on `/login` says the demo isn't enabled. Normal login is unaffected.
  - `GEMINI_KEY`: without it the AI buttons (suggest reply, lead score, chatbot, assistant) show "AI is not set up".
  - App email: `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER=support@repeatgrow.com`,
    `SMTP_PASS=<Workspace App Password>`, `SMTP_FROM="Repeat Grow <support@repeatgrow.com>"` (see item 5).
  - Optional: `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` for Google Sheets.
- [ ] **2. Rotate secrets that were shared in a chat while building.** Reset the Supabase **database password**
  (Project Settings → Database) and rotate the **service-role key**. The database password is only used by
  `scripts/run-migration.mjs`, so resetting it does not affect the site. The service-role key is used by the site:
  after rotating it, update `SUPABASE_SERVICE_ROLE_KEY` in Hostinger **and** `wacrm/.env.local` at the same time, or
  server features fail until you do. Never paste either into a chat again; keep `SUPABASE_DB_URL` in `.env.local` only.
- [x] **3. Captcha (Cloudflare Turnstile).** **ON** (site key confirmed in the live login page 26 Oct 2026). The Turnstile widget
  "Repeat Grow" exists in the Cloudflare account (hostnames `repeatgrow.com`, `www.repeatgrow.com`, `localhost`, mode
  Managed). The signup, login, forgot-password, Settings password form and the `demo` / `demo` login already send
  the captcha token. Steps: (a) add the **public** variable `NEXT_PUBLIC_TURNSTILE_SITE_KEY` on Hostinger (it is in
  `wacrm/.env.local`; it is baked in at build time, so **redeploy**); (b) open repeatgrow.com/login and check the
  security-check box appears; (c) **only then** go to Supabase → Authentication → Attack Protection, choose
  Turnstile and paste the **secret key** (kept in `wacrm/.env.local` as `TURNSTILE_SECRET_KEY`, used only here, never
  by the app, never in docs); (d) log in once to confirm. **Never do (c) before (a) and (b)**, or every signup and
  login fails. If you get locked out, untick Captcha in Supabase. Also tick "Prevent leaked passwords" if your plan
  has it.
- [ ] **3b. Mobile app (iOS + Android): IMPORTANT, in this order.** Built and pushed; first test APK (v1.0.1) is on the
  Desktop (`RepeatGrow-1.0.1.apk`); the owner has only done a first launch test so far.
  1. ~~Run the push table SQL (migration `078`)~~ Done 20 Oct 2026 (with `079` and `080`, checked against the live database).
  2. **Test the APK on a real Android phone** (intro, Try the demo, Inbox, a chat, Contacts, Overview, More) and report bugs.
  3. **Google Play** (US$25 one-time): create the app (name `Repeat Grow: WhatsApp CRM`, package `com.repeatgrow.app`, App,
     Free), then Testing > Internal testing > upload the **.aab** from `eas build -p android --profile production`
     (the Expo build page link; the debug-signed local APK cannot be uploaded), add testers, install via the opt-in link.
     Personal accounts need a **closed test with 12 testers for 14 days** before Production.
  4. **Push notifications on Android:** create a Firebase project, add the Android app `com.repeatgrow.app`, put the
     `google-services.json` path in `app.json` (`android.googleServicesFile`), upload an FCM V1 service-account key with
     `eas credentials`. The iOS push key is created by EAS with your Apple account.
  5. **Apple** (US$99/yr): Apple Developer account, create the app in App Store Connect, set `ascAppId` in `mobile/eas.json`,
     `eas build -p ios --profile production`, `eas submit -p ios`, TestFlight test, then App Review.
  6. **Store pages:** copy text and answers from `mobile/store/LISTING.md`, capture screenshots from the demo workspace, set
     the Privacy policy to `https://repeatgrow.com/privacy`, and fill in the data-safety and content-rating answers.
  7. Full guide: [MOBILE.md](./MOBILE.md), including "Building on this PC" (local APK build, no Expo login).
- [ ] **4. Lower the Supabase Auth rate limits** (Authentication → Rate Limits: emails per hour, sign-ins per IP).
- [ ] **5. Turn on app email (SMTP) and test it.** Add the `SMTP_*` variables (item 1) and restart. Then open
  `/admin/emails` → **Send all test emails** (they land in `restrogrow@gmail.com` marked `[TEST]`; check your phone
  too). The daily summary, billing reminders, number-health alerts, demo / deletion notices and team invites all use
  it. The Supabase dashboard SMTP is a *separate* setting that only covers sign-up / reset emails.
- [ ] **6. Paste the 6 Supabase email templates.** `/admin/emails` → pick each *Sent by Supabase* email →
  **Copy template HTML** → Supabase → Authentication → Email Templates (Confirm signup, Magic link, Reset password,
  Invite user, Change email, Reauthentication). Also copy each subject line.
- [ ] **7. Email deliverability.** Confirm SPF, DKIM and DMARC for `repeatgrow.com` in Hostinger DNS (Google Workspace →
  Admin console → Gmail → Authenticate email). Without them, mail may go to spam.
- [x] **8. Check the cron jobs exist on Hostinger** (done 26 Oct 2026: both run every minute; /api/health jobs ok) (see [Crons](#crons-background-jobs)) and that
  `AUTOMATION_CRON_SECRET` is set. Open `/admin/system`: every job (now 14, including `sla-alerts`,
  `scheduled-messages`, `journeys`, `ai-analysis`, `calcom-reminders`) should say OK.
- [ ] **9. Delete the plain-text demo passwords. NOT DONE: both files were still there on 22 Oct 2026.** The demo
  admin password was reset on 17 Oct, but `wacrm/.env.demo-login` and `demo-login.txt` (one folder above the repo)
  still sit in OneDrive. Move anything still needed to a password manager, delete both files, and change any of the
  five demo passwords in them that still work (the demo workspace is on the production database). See
  [Demo account](#8-demo-account).
- [ ] **9a. Make the public demo safer (5 minutes).** Since 22 Oct the app blocks the risky demo actions (see
  [Demo account](#8-demo-account)), but a visitor can still write directly to the database as far as the account's
  role allows, and change the account's password. (a) In Hostinger set `DEMO_LOGIN_EMAIL` /
  `DEMO_LOGIN_PASSWORD` to the demo **viewer** (Kabir Khan) for a mostly read-only demo, then redeploy. (b) Supabase
  → Authentication → turn on **Secure password change**. Decide (a) first: as a viewer the visitor can't edit
  sample data either.
- [x] **9c. Run migration `082_shopify_pending_installs.sql`** (done: table confirmed on production 26 Oct 2026) on production **before** deploying the Shopify install
  fix (Supabase SQL Editor or `node scripts/run-migration.mjs`). Without it, an App Store install by a merchant who
  isn't signed in fails with "Could not finish connecting".
- [ ] **9b. Enforce the Content Security Policy.** It only reports today (`Content-Security-Policy-Report-Only` in
  `next.config.mjs`). Flip it to `Content-Security-Policy` on a branch, click through every page, fix anything it
  blocks, then merge.
- [ ] **10. Decide what to do with the demo workspace.** It lives on the **production** Supabase project, so it shows
  up in `/admin` counts as a real account with 5 members. Keep it for testing, or delete it before you report numbers.
- [ ] **11. Merchants' own setup** (not yours): each customer pastes webhook URLs / secrets for WooCommerce,
  Shiprocket, Cal.com, Razorpay and inbound hooks, and adds the catalog ID and a `catalog_management` token for
  catalog sync. Steps are in [FEATURES.md](./FEATURES.md).

**Later (not urgent):**

- Welcome email is built but not sent — it needs a "welcome sent" flag column so it goes out once per account.
- Sign-in by one-time code (OTP): the Supabase templates already show a code, but the app's login/signup screens
  still use links. A "type your 6-digit code" screen is a separate piece of work.
- A "shared with" list on chats (today sharing = a notification + a note on the contact) needs a new database table.
- Public view-only chat link (expiring, revocable) — deliberately not built yet because it exposes customer messages.
- The longer list of known gaps (monthly broadcast cap on the direct send API, daily caps on invite emails, suspend-
  account button, enforcing the CSP, hiding the WhatsApp token column from viewers, DNS-rebinding guard for webhooks,
  a few exposed database helper functions) is in [TODO.md](../TODO.md).

---

## 1. What this is

Repeat Grow is a WhatsApp CRM for Indian businesses (shared inbox, contacts, pipelines, broadcasts, templates,
automations, flows, journeys, AI chatbot, WhatsApp forms, orders/payments, product catalog, reports, Shopify,
WooCommerce, Calendly, Cal.com, Shiprocket and Razorpay integrations, inbound webhooks, public API).
Next.js app on Hostinger Managed Node.js, Supabase (Postgres + Auth) for data, Meta WhatsApp Cloud API for messaging.

| Item | Value |
|---|---|
| Live site | https://repeatgrow.com |
| Code | https://github.com/Restrogrow/wacrm (private) |
| Production branch | `main` — **pushing to `main` builds and deploys** |
| Redesign branch | `ui-redesign` (already merged into `main`; kept only as history) |
| Support phone / WhatsApp | +91 63775 68749 |
| Sister product | RestroGrow — https://restrogrow.com (see [RESTROGROW_CONNECT.md](./RESTROGROW_CONNECT.md)) |

---

## 2. Mailboxes and addresses (all of them)

Google Workspace owns the `repeatgrow.com` mailboxes. `support@` is the real account; the others are "send mail as"
aliases.

| Address | What it is | Used for |
|---|---|---|
| `support@repeatgrow.com` | **Main Workspace account** | Default sender; SMTP login for the app *and* for Supabase Auth; customer support; security reports; default recipient of account-deletion alerts (`ADMIN_ALERT_EMAIL`) |
| `sales@repeatgrow.com` | Alias | Demo requests from `/demo` (`DEMO_REQUEST_EMAIL`); shown on the Contact page |
| `info@repeatgrow.com` | Alias | General enquiries; public listings; shown on the Contact page |
| `teamrepeatgrow@gmail.com` | Gmail | **Billing / recovery contact** for the Workspace purchase (it is *not* the Workspace login); receives **Sentry** error alerts; used for directory/backlink listings |
| `restrogrow@gmail.com` | Gmail | **Email test inbox** — every `[TEST]` email from `/admin/emails` goes here (`EMAIL_TEST_RECIPIENT`) |
| `support.repeatgrow@gmail.com` | Gmail, real account | Your own working login on the live Supabase project. Do not seed or edit it |
| `support.repeatgrow+demo@gmail.com` | Demo owner login | Test workspace owner. `+demo` goes to the `support.repeatgrow@gmail.com` inbox |
| `support.repeatgrow+priya@…` `+rahul@…` `+anjali@…` `+kabir@…` | Demo teammates | agent / agent / admin / viewer in the demo workspace |
| WhatsApp +91 63775 68749 | Phone | Support line used in email footers and invite messages |

> Gmail ignores everything after `+`, so all `support.repeatgrow+…@gmail.com` addresses are delivered to the same
> inbox, but Supabase treats each as a separate user.

---

## 3. Services and where to log in

| Service | Used for | Notes |
|---|---|---|
| **Hostinger** (Managed Node.js) | Hosting, env vars (hPanel), cron scheduler, DNS | Deploys on push to `main`. `next.config.mjs` is plain JS on purpose (older glibc) |
| **Supabase** (project ref `hfufrwjhajtpfzjbqocv`) | Postgres, Auth, storage | Migrations run by hand in the SQL Editor. Auth emails need Supabase's own SMTP setting |
| **Google Workspace** | `repeatgrow.com` mailboxes, SMTP | Sending uses an **App Password** for `support@` (myaccount.google.com/apppasswords) |
| **GitHub** `Restrogrow/wacrm` | Code + CI (Actions) | Private repo |
| **Meta for Developers / WhatsApp Manager** | WhatsApp Cloud API, Embedded Signup, WhatsApp Pay, Calling | App secret → `META_APP_SECRET` |
| **Google Gemini** | AI chatbot, AI flows, AI templates, **help assistant** | Key in `GEMINI_KEY` |
| **Sentry** (project `javascript-nextjs`) | Error tracking | Alerts → `teamrepeatgrow@gmail.com` |
| **UptimeRobot** | Uptime monitor on `/api/health` every 5 min | Down/up emails |
| **Google Analytics 4** | Marketing-site analytics only (`G-L56ZRQGJ67`) | Never loaded inside the signed-in app |
| **Shopify Dev Dashboard** | Shopify app (one-click connect) | Config in `shopify/shopify.app.toml` |
| **Calendly** | Booking reminders | Needs a paid Calendly plan on the customer's side |

---

## 4. Email system

### 4.1 Two senders (important to understand)

1. **The app** sends: daily summary, billing reminders, number-health alerts, demo-request and deletion notices, team
   invites. Uses `SMTP_*` environment variables (code: `src/lib/email/mailer.ts`).
2. **Supabase** sends: sign-up confirmation, magic link / login code, password reset, invite, email change,
   reauthentication. Uses the SMTP settings **inside the Supabase dashboard** (Authentication → Emails → SMTP:
   `smtp.gmail.com`, port `465`, user `support@repeatgrow.com`, App Password). Set up from 13 Oct 2026; re-check it if sign-up emails ever stop.

Both use the same Workspace mailbox. If either stops sending, the first suspect is an expired/revoked App Password.

### 4.2 Every email (21)

Preview any of them, and send yourself a sample, at **`/admin/emails`** (platform admins only). Catalogue source:
`src/lib/email/catalog.ts`; layouts: `src/lib/email/branded.ts`, `src/lib/email/content.ts`.

| Email | Sent by | When | Goes to | Live? |
|---|---|---|---|---|
| Confirm signup (link + 6-digit code) | Supabase | New email/password sign-up | The new user | ✅ paste template |
| Magic link / login code | Supabase | Email-code sign-in | The user | ✅ only if enabled |
| Reset password | Supabase | "Forgot password" | The user | ✅ paste template |
| Invite user | Supabase | Invite sent from the Supabase dashboard | The invitee | ➖ rarely used |
| Change email | Supabase | User changes email | The user | ✅ |
| Reauthentication code | Supabase | Sensitive change needs a code | The user | ➖ needs Supabase setting |
| Team invite | App | Admin types an email in *Invite member* | The invitee | ✅ |
| Welcome | App | After sign-up | The new owner | ❌ built, not wired (needs DB flag) |
| Trial ends in 2 days | App · cron | 2 days before trial end | Account owner | ✅ |
| Last day of trial | App · cron | Last trial day | Account owner | ✅ |
| Trial ended | App · cron | Day trial ends | Account owner | ✅ |
| Plan renews in 3 days | App · cron | 3 days before plan end | Account owner | ✅ |
| Plan expired | App · cron | Day plan ends | Account owner | ✅ |
| Daily summary | App · cron | Daily, at each account's chosen hour | Addresses set in Settings → Daily summary | ✅ |
| Number health — heads up | App · cron | Quality/limit drops | Account owner | ✅ |
| Number health — action needed | App · cron | Number limited/blocked | Account owner | ✅ |
| New demo request | App | Visitor submits `/demo` | `sales@repeatgrow.com` | ✅ |
| Account deletion request | App | User asks to delete account | `support@repeatgrow.com` | ✅ |
| Account deleted (approved) | App | You approve the request | The user | ✅ |
| Deletion request declined | App | You decline the request | The user | ✅ |
| SMTP test | App | Test button | `restrogrow@gmail.com` | ✅ |

Billing emails are sent once per stage per account, only in Indian daytime. Marked "cron" = fired by the main cron.

### 4.3 Environment variables that control email

| Variable | Meaning | Default |
|---|---|---|
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Outgoing mail (all required except `SMTP_FROM`) | none — email is disabled without them |
| `ADMIN_ALERT_EMAIL` | Who gets account-deletion alerts (comma-separated) | `support@repeatgrow.com` |
| `DEMO_REQUEST_EMAIL` | Who gets demo requests (comma-separated) | `sales@repeatgrow.com` |
| `EMAIL_TEST_RECIPIENT` | Where `/admin/emails` test mails go | `restrogrow@gmail.com` |

When SMTP is not configured, features that email say so (or skip quietly) instead of failing; `/admin/emails` still
previews everything and shows an amber "not configured" notice.

---

## 5. Crons (background jobs)

Hostinger calls these URLs with the header `x-cron-secret: <AUTOMATION_CRON_SECRET>`.

| Endpoint | How often | What it does |
|---|---|---|
| `GET /api/automations/cron` | **Every minute** | Delayed automation steps · scheduled broadcasts · **scheduled chat messages** · Shopify abandoned-cart messages · Calendly and **Cal.com** 24 h / 1 h reminders · **daily summary emails** · WhatsApp **number-health** check (daily per account) · **trial/renewal reminder emails** · **reply-time (SLA) alerts** · **AI lead scoring** · **Journeys** (date, drip and win-back messages) |
| `GET /api/flows/cron` | Every 5 minutes is enough | Times out abandoned flow runs so customers can re-trigger flows |
| `GET /api/health` | Every 5 min (UptimeRobot) | Database + job heartbeats; no secret needed |

Each job records a heartbeat; `/admin/system` shows OK / Failing / Not running for each. If "Not running" appears,
the scheduler stopped calling the URL or the secret is wrong. Details: [OPERATIONS.md](./OPERATIONS.md).

---

## 6. Admin pages (platform admins only)

Access = a row in the `platform_admins` table (Supabase table editor, column `user_id` = the user's id from
Authentication → Users). Everyone else gets a 404. A workspace admin (even the demo admin) is **not** a platform admin.

| Page | Purpose |
|---|---|
| `/admin` | Sign-ups, activity, funnel, accounts table, demo requests, deletion requests |
| `/admin/accounts/[id]` | One account: members, plan editor, WhatsApp diagnostics |
| `/admin/system` | Database, required env vars, every job, last 50 failed webhooks |
| `/admin/emails` | **Preview every email and send test copies** |
| `/admin/blog` | **Blog manager**: write, schedule and publish posts (markdown editor, SEO checklist, image upload). Run migration `060` first |
| `/admin/security` | **Security & fraud report**: audit findings with status, owner to-dos, and a playbook for fake trials and scams. Edit the content in `src/lib/security-report.ts` |

---

## 7. Environment variables

The full table (what each one does, required vs optional) is in the README →
[Environment variables](../README.md#environment-variables). `NEXT_PUBLIC_*` values are baked in at build time — redeploy
after changing them. Where they live: **Hostinger hPanel** for production, **`wacrm/.env.local`** locally
(git-ignored). Present locally today: Supabase URL/keys, `ENCRYPTION_KEY`, `META_APP_SECRET`,
`AUTOMATION_CRON_SECRET`, `DEMO_LOGIN_EMAIL` / `DEMO_LOGIN_PASSWORD`. **Not** present locally: `SMTP_*`, `GEMINI_KEY`
(so the help assistant, AI suggestions and email sending cannot be tried on this machine until you add them).
`SUPABASE_DB_URL` is a local-only variable for `scripts/run-migration.mjs`; never put it in Hostinger.

---

## 8. Demo account

> **Public demo login — quick reference**
>
> - **Visitors:** on `/login` type `demo` / `demo`. They become **Anjali Rao**, admin of the demo workspace (sample data only; not a platform admin).
> - **Account:** `support.repeatgrow+anjali@gmail.com` (the `+anjali` is part of the address; it lands in the `support.repeatgrow@gmail.com` inbox). Type it exactly, no quotes.
> - **Where the password lives:** only in Hostinger env vars `DEMO_LOGIN_EMAIL` and `DEMO_LOGIN_PASSWORD` (and `wacrm/.env.local` locally). It was reset on 17 Oct 2026 when the old password file was deleted. Never put it in the repo or docs.
> - **Turn off:** delete the two env vars and redeploy, or change the user's password in Supabase.
> - **Change password:** Supabase → Authentication → Users → the demo admin → new password; update `DEMO_LOGIN_PASSWORD` on Hostinger; redeploy.
> - **Blocked for the demo (since 22 Oct 2026):** members and invitations, API keys, ownership transfer, account deletion, billing, the daily-summary settings, WhatsApp setup, sending messages / broadcasts / calls / forms / reactions, scheduled messages, CSAT requests, bulk inbox actions, chat sharing, journey enrolment, integrations, payment links, short links. These return 403 "This is turned off in the demo". The list is in `src/lib/auth/demo-guard.ts` and is checked in `src/proxy.ts` (the mobile app's bearer token too).
> - **Still possible:** edit sample data, use the AI features (capped by the demo account's daily AI limits), and anything the account's role allows by writing to the database directly from the browser. A visitor can also change the account's password through Supabase. See to-do 9a.
> - Rate limited to 20 attempts/hour/IP. Keep real customer data out of it.

A fully populated test workspace on the **production** Supabase project, for previewing the UI.

- **Owner:** `support.repeatgrow+demo@gmail.com`. **Passwords** are no longer stored in plain-text files (deleted 17 Oct 2026). Keep them in a password
  manager. Never commit them.
- **Teammates:** Priya Sharma (agent), Rahul Verma (agent), Anjali Rao (admin), Kabir Khan (viewer).
- **Data:** 12 contacts, 7 chats with messages, 9 deals, templates, broadcasts, automations, forms, orders, saved
  replies, AI chatbot knowledge, notifications. Shopify, Calendly and WhatsApp are **not** connected; Flows are not seeded.
- **Plan:** Pro for a year.
- **Public `demo` / `demo` login:** typing `demo` as both email and password on `/login` signs anyone into the demo
  workspace as the account named by the server variables `DEMO_LOGIN_EMAIL` / `DEMO_LOGIN_PASSWORD` (today: the demo
  **admin**, Anjali Rao). The route is `POST /api/demo-login`, rate limited to 20 per hour per IP, and does nothing
  (returns 404) when the variables are unset. **Risks:** anyone on the internet can use it. The app blocks the risky
  actions (quick reference above), but the visitor can still change demo data. It is not a platform admin and cannot
  see other accounts (row-level security). Keep real customer data out of the demo workspace; change the demo
  account's password to switch the public login off.
- **Re-create:** delete the demo user in Supabase, then `node scripts/seed-demo.mjs`. It refuses to touch a demo user
  older than an hour, and only writes inside the demo account.

---

## 9. Deploying and branches

1. Work on a branch, push, open a pull request. CI (GitHub Actions) runs lint, type-check, unit tests, a production build and the end-to-end tests.
2. **Merging to `main` deploys to production** on Hostinger.
3. Run any new SQL in `supabase/migrations/` **before** the code that needs it goes live: in the Supabase SQL Editor, or
   from a developer machine with `node scripts/run-migration.mjs <files>` (needs `SUPABASE_DB_URL` in `.env.local`;
   see [OPERATIONS.md](./OPERATIONS.md#running-migrations)). Always check afterwards that the new tables exist.
4. After changing a `NEXT_PUBLIC_*` variable, redeploy.

**Two databases (since 22 Oct 2026).** Test and production data are kept apart:

| | Supabase project | Used by |
|---|---|---|
| **Production** | the live project | repeatgrow.com (Hostinger env vars). Real accounts plus the public demo workspace (made-up sample data) |
| **Development** | `repeatgrow-dev` (`tldvpdlnzwtcvxerknvk`) | `npm run dev` on your computer and all testing. Its own demo account from `scripts/seed-demo.mjs` |

- `wacrm/.env.local` points at **repeatgrow-dev**. Its keys also sit in `.env.dev.local`; the old live settings are
  backed up in `.env.prod.local`. All three are git-ignored. Never copy production keys into `.env.local` again.
- New migrations: run them on **dev first** (`node scripts/run-migration.mjs <file>` uses `.env.local`), test, then
  on production in the Supabase SQL Editor before merging.
- `npm run security:check` against dev (reads `.env.local`): 103 tables, none readable without signing in.
- Shopify's protected-customer-data answer "test and production data separated" (#11) relies on this setup.

Checks before merging: `npx tsc --noEmit`, `npx eslint src`, `npx vitest run` (all passing at last review, 22 Oct 2026: 1,437 tests).

---

## 10. Where things are in the code

| Area | Path |
|---|---|
| Sidebar, top bar, page banners, Ctrl+K | `src/components/layout/` |
| Email layouts, catalogue, sender | `src/lib/email/` · admin page `src/app/admin/emails/` |
| Help assistant (floating bubble) | `src/components/assistant/` · `src/lib/ai/app-assistant.ts` · `src/app/api/assistant/` |
| Assign / share / export a chat | `src/components/inbox/share-chat-button.tsx` · `src/app/api/inbox/conversations/[id]/share/` |
| Sign-in showcase panel | `src/components/auth/auth-showcase.tsx` |
| Demo seed | `scripts/seed-demo.mjs` |
| Migration runner | `scripts/run-migration.mjs` |
| Blog admin, security report | `src/app/admin/blog/` · `src/app/admin/security/` · `src/lib/security-report.ts` |
| Theme (mint green default) | `src/app/globals.css`, `src/lib/themes.ts` |
| Demo login and what it may not do | `src/app/api/demo-login/` · `src/lib/auth/demo-guard.ts` · `src/proxy.ts` |
| AI quotas (per plan, per day) | `src/lib/ai/quota.ts` |
| AI safety (secrets, prompt injection) and Gemini client | `src/lib/ai/safety.ts` · `src/lib/ai/gemini.ts` |
| URL check used everywhere | `src/lib/url.ts` |
| Security incident response policy (Shopify Level 2 data) | `docs/SECURITY_INCIDENT_RESPONSE.md` |
| Outbound request guard (SSRF) | `src/lib/webhooks/ssrf.ts` |
| API buttons / lists | `src/lib/whatsapp/send-message.ts` · `docs/public-api.md` |

---

## 11. Change log (admin-relevant)

- **1 Dec 2026** — A second, Custom-distribution Shopify app ("Repeat
  Grow Fast Onboarding", client ID `392cf01fa0675e69454f91e54d0e0666`)
  lets the team connect a new merchant over OAuth in under a minute
  (Partner Dashboard → Distribution → generate a per-store install link)
  instead of the 30-minute manual webhook setup, while the public app's
  App Store submission is still in review. Needs
  `SHOPIFY_CUSTOM_API_KEY` / `SHOPIFY_CUSTOM_API_SECRET` on the server
  (set). IP allowlist is populated but **not yet enforced** — turn it on
  before the first real merchant install. No migration. Full write-up:
  [`shopify/README.md` → Fast onboarding](../shopify/README.md#fast-onboarding-custom-app).
- **30 Nov 2026** — AI chatbot now sends real WhatsApp product cards from
  the catalog instead of only answering from the text knowledge base;
  public-sync Shopify stores get their real collections auto-synced for
  this. Migration 109. Full write-up:
  [FEATURES.md → Catalog](./FEATURES.md#catalog).
- **29 Nov 2026** — Razorpay webhook is now created automatically via
  Razorpay's own API on connect, no more manual dashboard paste; falls
  back to the old manual flow if that call fails. Migration 108.
- **26 Nov 2026** — Shopify: "Order total" is a plain number (no more
  double-₹ in templates that already had one), new "Amount paid"
  variable, and a "Payment link for balance" button that creates a
  48-hour Razorpay payment link for a COD order's outstanding balance
  and marks it paid + tagged `cod-to-prepaid` once Razorpay confirms.
  Needs the account's Razorpay connection and the new `write_orders`
  Shopify scope — not deployed yet (CLI token is on file, deploy is
  on hold pending a go-ahead, since it likely means an App Store
  re-review and every connected merchant reconnecting). Migration 105.
  Full write-up: [FEATURES.md → Shopify](./FEATURES.md#shopify).

  _Entries between 24 Oct and 25 Nov 2026 were not logged here — see
  [CHANGELOG.md](../CHANGELOG.md) for what actually shipped in that
  window (management fee, broadcast pacing, AI credits, Billing API,
  pricing sync, "COD out for delivery," and more)._

- **23 Oct 2026** — Catalog fixes from the first live Commerce Manager test (Fetch still blocked by Meta access, see
  to-do 0). Build version label in the sidebar and `/api/health`. New prices: Starter ₹999 / Growth ₹1,999 / Pro
  ₹3,999 with plan contents (AI chatbot from Growth, AI voice agent on Pro) shown on the site but **not enforced**.
  Meta Tech Provider blog post and mentions. Shiprocket App Store partner request submitted. No migration needed.
- **22 Oct 2026 (night)** — Switching WhatsApp numbers: chats, broadcasts and templates now belong to the number (templates:
  the Business Account) they ran on (migration 083). Only the connected number's show; reconnecting the old number brings
  its history back. Contacts stay shared.
- **22 Oct 2026 (evening)** — Separate dev database `repeatgrow-dev`: all 82 migrations applied, isolation check
  passes, sample demo seeded; local `.env.local` switched to it. `seed-demo.mjs` fixed for folders with spaces and
  for doubled broadcast counts (the live demo's broadcasts still show 200%).
- **22 Oct 2026 (later)** — Shopify App Store prep: install starts OAuth immediately (pending installs, migration 082,
  `/api/integrations/shopify/claim`); Shopify order messages free after the trial; listing assets in
  `shopify-listing/` (one folder above the repo).
- **22 Oct 2026** — Security review of the whole app. Public demo login now blocked from members, API keys,
  ownership, billing, deletion, WhatsApp setup, real sends, integrations, payment and short links. AI chatbot gets a
  daily cap per plan and no longer sends customers' card numbers / OTPs / passwords to Gemini; all AI requests time
  out. Buttons and lists in the public API (`type: "interactive"`, `reply_id` in `message.received`) with stricter
  checks, and an "Interactive" bubble in the inbox. Found the plain-text demo password files still on disk (to-do 9).
  No migration needed.

- **17 Oct 2026 (later)** — Blog manager (`/admin/blog`), security audit and fixes (`/admin/security`), sign-up abuse
  guard, public demo login, ad attribution, catalog (product library, Meta sync both ways, store sync, picker, stock),
  Reports, business hours / SLA, notes and mentions, bulk inbox actions, segments and merge, scheduled messages, CSAT,
  activity log, WooCommerce, Razorpay payment links, Shiprocket, Cal.com, inbound webhooks and alerts, website
  widget, short links, AI suggestions and lead scoring, Journeys. Migrations 059 to 077. Two-factor login was built and
  then removed at the owner's request.
- **13 Oct 2026** — Supabase Auth custom SMTP set up with `support@repeatgrow.com` (Google Workspace App Password).
- **17 Oct 2026** — Green redesign, new sidebar, sections moved out of Settings (AI chatbot, forms, orders, Shopify,
  Calendly, connected apps, templates, QR link, daily summary), chat assign/share/export, help assistant,
  unified branded email system, `/admin/emails`, team-invite email, this handbook. Demo workspace created.
  Old `/settings?tab=…` links redirect to the new pages.
