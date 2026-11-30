import { createClient } from '@supabase/supabase-js'
import { expect, test } from '@playwright/test'

// Service-role client for assertions the UI can't prove on its own —
// e.g. "deleted" in the UI isn't proof a row is actually gone server-
// side if a delete silently affects zero rows (a real RLS footgun:
// Postgres returns success with 0 rows affected, not an error).
const db =
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
    : null

// Signed-in tests against a dedicated e2e test account. Real password
// sign-in goes through Turnstile, which a headless browser can never
// pass (that's the point of it) — so instead of fighting that, these
// mint a session directly via /api/e2e/login, a narrow, secret-gated
// bypass that only works for this one test account (see that route).
// Run with:
//
//   E2E_LOGIN_EMAIL=... E2E_LOGIN_SECRET=... npm run test:e2e -- signed-in
//
// Skipped when those variables are not set (e.g. in CI today).

const email = process.env.E2E_LOGIN_EMAIL
const secret = process.env.E2E_LOGIN_SECRET

test.skip(!email || !secret, 'set E2E_LOGIN_EMAIL and E2E_LOGIN_SECRET to run signed-in tests')

// All tests sign in as the same single account — generateLink's token
// is single-use, so two workers logging in at once race and one gets
// "invalid or expired". Serial keeps that from happening.
test.describe.configure({ mode: 'serial' })

test.beforeEach(async ({ page }) => {
  const res = await page.request.post('/api/e2e/login', { headers: { 'x-e2e-secret': secret! } })
  if (!res.ok()) throw new Error(`e2e login failed: ${res.status()} ${await res.text()}`)
})

test('inbox loads', async ({ page }) => {
  await page.goto('/inbox')
  await expect(page.getByPlaceholder(/search/i).first()).toBeVisible({ timeout: 20_000 })
})

test('contacts list loads', async ({ page }) => {
  await page.goto('/contacts')
  await expect(page.getByRole('heading', { name: 'Contacts', level: 1 })).toBeVisible({ timeout: 20_000 })
})

test('broadcasts list loads', async ({ page }) => {
  await page.goto('/broadcasts')
  await expect(page.getByRole('heading', { name: 'Broadcasts' })).toBeVisible({ timeout: 20_000 })
})

test('settings loads', async ({ page }) => {
  await page.goto('/settings')
  await expect(page).toHaveURL(/\/settings/)
})

test('your data page offers download and delete (not clicked)', async ({ page }) => {
  await page.goto('/settings?tab=your-data')
  await expect(page.getByRole('button', { name: 'Download my data' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'Delete my account' })).toBeVisible()
})

// A real write flow, not just a page load: create a contact, confirm it
// appears, then delete it — leaves no data behind on the test account.
test('create and delete a contact', async ({ page }) => {
  test.setTimeout(60_000)
  const unique = Date.now()
  const name = `E2E Test Contact ${unique}`
  // Unique per run, not just the name — a stray contact left behind by
  // an earlier failed run (e.g. a retry that fired twice) would
  // otherwise permanently collide with this fixed number on every
  // future run, via the app's own (correct) duplicate-phone check.
  const phone = `+9199${String(unique).slice(-8)}`

  await page.goto('/contacts')
  // The contact form's submit reads the session via the browser-side
  // Supabase client, which needs a moment to hydrate from cookies after
  // /api/e2e/login's server-side handover (unlike a normal browser
  // sign-in, where the client already holds the session in memory).
  // Slowest right after a fresh login (no other page has warmed it up
  // yet) — retry the submit rather than guessing a fixed delay.
  await page.getByRole('button', { name: 'Add Contact' }).click()
  await page.locator('#cf-name').fill(name)
  await page.locator('#cf-phone').fill(phone)

  const row = page.getByRole('row', { name: new RegExp(name) })
  await expect(async () => {
    if (await page.getByRole('dialog', { name: 'Add Contact' }).isVisible()) {
      await page.getByRole('button', { name: 'Create', exact: true }).click()
    }
    await expect(row).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 45_000, intervals: [1_000] })

  if (db) {
    await expect
      .poll(async () => (await db.from('contacts').select('id').eq('name', name).maybeSingle()).data?.id, {
        timeout: 10_000,
      })
      .toBeTruthy()
  }

  // Same session-hydration risk on delete as on create — retry the
  // confirm click too, and verify the row is actually gone server-side:
  // Postgres RLS returns success with 0 rows affected, not an error, so
  // the UI closing the dialog is not proof anything was deleted.
  await expect(async () => {
    if (await row.isVisible().catch(() => false)) {
      await row.getByRole('button').last().click()
      await page.getByRole('menuitem', { name: 'Delete' }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
    }
    await expect(row).not.toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 45_000, intervals: [1_000] })

  if (db) {
    await expect
      .poll(async () => (await db.from('contacts').select('id').eq('name', name).maybeSingle()).data, {
        timeout: 10_000,
      })
      .toBeNull()
  }
})
