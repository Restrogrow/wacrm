// ============================================================
// GET /api/shopify-dashboard
//
// Data for the "Shopify dashboard" page. Open to any account member
// (viewer+) — same visibility tier as Catalog/Orders, no admin gate.
// ============================================================

import { NextResponse } from 'next/server'

import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account'
import { loadShopifyDashboardData } from '@/lib/shopify-dashboard/queries'

export async function GET() {
  try {
    const ctx = await getCurrentAccount()
    const data = await loadShopifyDashboardData(ctx.supabase, ctx.accountId)
    return NextResponse.json(data)
  } catch (err) {
    return toErrorResponse(err)
  }
}
