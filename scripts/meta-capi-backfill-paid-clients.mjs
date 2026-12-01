// One-off backfill for "Send Purchase to Meta" (migration 110,
// lib/meta-capi/purchase-event.ts).
//
// Contacts already tagged "Paid client" before this feature existed
// never had a Purchase event sent. This finds them, and for each one
// that (a) has an ad_ctwa_clid already captured (migration 062 — every
// ad-referral message since 17 Oct 2026 has this, so there's no need to
// mine raw webhook payloads: the column already carries it) and (b) has
// no Purchase event already logged, sends one — using the tag's
// created_at as the payment date proxy (a plain tag carries no real
// payment timestamp). Meta's Conversions API only accepts events up to
// 7 days old, so anything older than that is skipped and reported, not
// silently dropped.
//
// Safe to re-run: skips contacts that already have a 'sent' row.
//   node scripts/meta-capi-backfill-paid-clients.mjs
//   node scripts/meta-capi-backfill-paid-clients.mjs --dry-run

import { readFileSync } from 'fs'
import crypto from 'crypto'

const GRAPH_API_VERSION = 'v27.0'
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000
const DRY_RUN = process.argv.includes('--dry-run')

const envText = readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
const env = {}
for (const line of envText.split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}
const {
  ENCRYPTION_KEY: encryptionKey,
  NEXT_PUBLIC_SUPABASE_URL: supaUrl,
  SUPABASE_SERVICE_ROLE_KEY: serviceKey,
} = env
for (const [k, v] of Object.entries({ ENCRYPTION_KEY: encryptionKey, NEXT_PUBLIC_SUPABASE_URL: supaUrl, SUPABASE_SERVICE_ROLE_KEY: serviceKey })) {
  if (!v) {
    console.error(`Missing ${k} — this script needs the .env.local for the environment you want to backfill (production, if that's where the real "Paid client" contacts are).`)
    process.exit(1)
  }
}

function decrypt(encryptedText) {
  const parts = encryptedText.split(':')
  if (parts.length === 3) {
    const [ivHex, ctHex, tagHex] = parts
    const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(encryptionKey, 'hex'), Buffer.from(ivHex, 'hex'))
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'))
    return decipher.update(ctHex, 'hex', 'utf8') + decipher.final('utf8')
  }
  if (parts.length === 2) {
    const [ivHex, ctHex] = parts
    const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(encryptionKey, 'hex'), Buffer.from(ivHex, 'hex'))
    return decipher.update(ctHex, 'hex', 'utf8') + decipher.final('utf8')
  }
  throw new Error('Unrecognised encrypted-token format')
}

async function supabase(path, init = {}) {
  const res = await fetch(`${supaUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  })
  if (!res.ok) throw new Error(`Supabase ${path} → HTTP ${res.status}: ${await res.text()}`)
  return res.status === 204 ? null : res.json()
}

async function sendOnce(datasetId, token, wabaId, { eventId, ctwaClid, eventTimeUnix, amount, currency }) {
  const res = await fetch(`https://graph.facebook.com/${GRAPH_API_VERSION}/${datasetId}/events?access_token=${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      data: [{
        event_name: 'Purchase',
        event_time: eventTimeUnix,
        event_id: eventId,
        action_source: 'business_messaging',
        messaging_channel: 'whatsapp',
        user_data: { whatsapp_business_account_id: wabaId, ctwa_clid: ctwaClid },
        custom_data: { currency, value: amount },
      }],
    }),
  })
  return { ok: res.ok, status: res.status, body: (await res.text()).slice(0, 2000) }
}

async function main() {
  console.log(DRY_RUN ? '--- DRY RUN: nothing will be sent or written ---' : '--- Live run ---')

  const rows = await supabase(
    `contact_tags?select=contact_id,created_at,tags!inner(name),contacts!inner(id,account_id,ad_ctwa_clid,name,phone)` +
    `&tags.name=eq.${encodeURIComponent('Paid client')}`
  )
  console.log(`Found ${rows.length} contact(s) tagged "Paid client".`)

  const configCache = new Map()
  let sent = 0, skippedNoClid = 0, skippedOld = 0, skippedAlready = 0, skippedNoConfig = 0, failed = 0

  for (const row of rows) {
    const contact = row.contacts
    const contactId = contact.id
    const accountId = contact.account_id
    const ctwaClid = contact.ad_ctwa_clid
    const label = contact.name || contact.phone || contactId

    if (!ctwaClid) {
      console.log(`SKIP  ${label}: no ad_ctwa_clid — not from an ad (and no raw webhook store to recover it from).`)
      skippedNoClid++
      continue
    }

    const eventId = `paid_${contactId}_tag`
    const existing = await supabase(`meta_purchase_events?account_id=eq.${accountId}&event_id=eq.${encodeURIComponent(eventId)}&select=status`)
    if (existing.some((e) => e.status === 'sent')) {
      skippedAlready++
      continue
    }

    const paymentDate = new Date(row.created_at)
    if (Date.now() - paymentDate.getTime() > SEVEN_DAYS_MS) {
      console.log(`SKIP  ${label}: tagged ${paymentDate.toISOString()} — older than Meta's 7-day window.`)
      skippedOld++
      continue
    }

    if (!configCache.has(accountId)) {
      const [config] = await supabase(`whatsapp_config?account_id=eq.${accountId}&select=waba_id,access_token,meta_dataset_id`)
      configCache.set(accountId, config ?? null)
    }
    const config = configCache.get(accountId)
    if (!config?.meta_dataset_id || !config?.access_token) {
      console.log(`SKIP  ${label}: account ${accountId} has no Meta dataset id / WhatsApp connection set up.`)
      skippedNoConfig++
      continue
    }

    if (DRY_RUN) {
      console.log(`WOULD SEND ${label} (account ${accountId}), event_time ${paymentDate.toISOString()}`)
      continue
    }

    const token = decrypt(config.access_token)
    let result
    for (let attempt = 1; attempt <= 3; attempt++) {
      result = await sendOnce(config.meta_dataset_id, token, config.waba_id ?? '', {
        eventId,
        ctwaClid,
        eventTimeUnix: Math.floor(paymentDate.getTime() / 1000),
        amount: 799,
        currency: 'INR',
      })
      if (result.ok) break
      if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * 1000))
    }

    await supabase('meta_purchase_events', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({
        account_id: accountId,
        contact_id: contactId,
        event_id: eventId,
        source: 'backfill',
        ctwa_clid: ctwaClid,
        amount: 799,
        currency: 'INR',
        event_time: paymentDate.toISOString(),
        status: result.ok ? 'sent' : 'failed',
        attempts: 3,
        http_status: result.status,
        response_summary: result.body,
        error: result.ok ? null : `failed after 3 attempts`,
        sent_at: result.ok ? new Date().toISOString() : null,
      }),
    })

    if (result.ok) { console.log(`SENT  ${label}`); sent++ }
    else { console.log(`FAIL  ${label}: HTTP ${result.status} ${result.body}`); failed++ }
  }

  console.log('\n--- Summary ---')
  console.log(`sent: ${sent}, failed: ${failed}, already sent: ${skippedAlready}, no ad click id: ${skippedNoClid}, older than 7 days: ${skippedOld}, no Meta config: ${skippedNoConfig}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
