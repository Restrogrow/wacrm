# Shopify app configuration

`shopify.app.toml` is the configuration of Repeat Grow's Shopify app
(Dev Dashboard → Repeat Grow). Released as version `repeat-grow-2`.

| Setting | Value |
|---|---|
| Distribution | Public (Shopify App Store) — permanent |
| App URL | `https://repeatgrow.com/api/integrations/shopify/install` |
| Embedded | No (Repeat Grow runs on its own site) |
| Redirect URL | `https://repeatgrow.com/api/integrations/shopify/callback` |
| Scopes | `write_orders`, `read_fulfillments`, `read_products`, `read_customers` |
| Install flow | Authorization code grant (`use_legacy_install_flow = true`) |
| Compliance webhooks | `https://repeatgrow.com/api/integrations/shopify/webhooks` |
| Webhooks API version | `2026-10` |

## Deploying a change

Edit `shopify.app.toml`, then from this folder:

```bash
# Token: Dev Dashboard → Repeat Grow → Settings → App automation token.
# Pass it only as an environment variable; never commit it.
SHOPIFY_CLI_PARTNERS_TOKEN=atkn_... npx @shopify/cli app deploy \
  --allow-updates --client-id 8c7214736524cd94400c17d2232b2515 \
  --message "what changed"
```

This releases a new app version immediately. The distribution method
and the App Store listing can't be set from the CLI — use the Partner
Dashboard (partners.shopify.com → App distribution → Repeat Grow).

Widening a scope (e.g. `read_orders` → `write_orders`, added for the
Razorpay balance-payment-link flow) likely triggers a mandatory Shopify
App Store re-review for a public app, and every merchant who already
installed needs to reconnect once before the new access applies — see
`missingScopes()` in `src/lib/shopify/config.ts` and the "Reconnect
Shopify" banner in Settings → Shopify. Run the deploy above only after
you're ready to go through that review; existing installs keep working
on their old scopes (minus the new feature) until they reconnect.

## Fast onboarding (Custom app)

The public app above needs Shopify App Store approval, which can take
weeks, and the no-review fallback (manual webhook paste, see
[`docs/INTEGRATIONS.md`](../docs/INTEGRATIONS.md)) takes a new merchant
about 30 minutes to set up by hand. A second, Custom-distribution
Shopify app — **"Repeat Grow Fast Onboarding"** (Dev Dashboard → Repeat
Grow org, client ID `392cf01fa0675e69454f91e54d0e0666`) — reuses the
exact same OAuth code so the team can get a new merchant connected in
under a minute while the public app is still in review.

| Setting | Value |
|---|---|
| Distribution | Custom — permanent, confirmed 1 Dec 2026 |
| App URL | `https://repeatgrow.com` |
| Embedded | No |
| Redirect URL | `https://repeatgrow.com/api/integrations/shopify/callback` (same as the public app) |
| Scopes | `write_orders`, `read_fulfillments`, `read_products`, `read_customers` (same as the public app) |
| IP allowlist | Set (not yet enforced) — Dev Dashboard → this app → Settings → IP allowlist. Required by Shopify since 20 Nov 2026 before a Custom app can install on any store outside Repeat Grow's own Partner org. **Turn on "Enforce IP allowlist" before the first real merchant install.** |
| Server env | `SHOPIFY_CUSTOM_API_KEY`, `SHOPIFY_CUSTOM_API_SECRET` (this app's client ID / secret) |

**Onboarding a merchant:**

1. In Shopify Partners (partners.shopify.com → this app → **Distribution**),
   enter the merchant's `*.myshopify.com` domain and click **Generate link**.
   A Custom app only installs on the one store its link was generated
   for (or stores in the same Shopify Plus organization) — it is not a
   generic self-serve link like the public app's.
2. Send that link to the merchant. They approve on Shopify's consent
   screen and the connection completes exactly like the public app's
   (webhooks auto-created, `/callback` saves the store).
3. Once the public app is approved, new merchants go through it instead;
   there's no automatic migration off the Custom app for ones already
   connected through it — they'd disconnect and reconnect via the public
   app's normal flow if that's ever wanted.

Code: `shopifyAppCredentials(variant)` in `src/lib/shopify/config.ts`
(`'public' | 'custom'`, defaults to `'public'`); `/api/integrations/shopify/install`
picks `custom` from `?variant=custom` (a Shopify-signed request always
forces `public` — a Custom app has no App Store listing to redirect
from); `/callback` recovers which app a round-trip used from a prefix on
the existing `shopify_oauth_state` cookie value, no new cookie needed.

## App Store submission checklist

- [x] Public distribution selected
- [x] Compliance webhooks configured (handled in
      `src/app/api/integrations/shopify/webhooks/route.ts`)
- [x] Not embedded; install → OAuth consent immediately (Shopify-signed
      install, no login first) → sign in / sign up → `/claim` attaches the
      store → Settings → Shopify. Needs migration `082_shopify_pending_installs.sql`
- [x] Pricing: one Free plan. Shopify order messages are plan-exempt
      (`planExempt` in `send-message.ts`), so they keep sending after the trial
- [ ] Protected customer data access requested (Level 2: name, email,
      phone, address) with justifications
- [ ] App Store listing: name, tagline, description, icon (1200×1200),
      screenshots, demo video, pricing ("Free to install"), support
      email, privacy policy URL (https://repeatgrow.com/privacy)
- [ ] Reviewer test account with WhatsApp connected, written test steps
      and a screen recording
- [ ] Submit for review (Partner Dashboard → App distribution → Repeat Grow)
