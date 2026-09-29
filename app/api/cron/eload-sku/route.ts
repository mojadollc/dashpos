import { NextRequest, NextResponse } from "next/server"
import { refreshSkuCache } from "@/app/api/eload/route"

// POST /api/cron/eload-sku
// Called manually from the management panel to force a full GBits SKU refresh.
export async function POST(req: NextRequest) {
  const secret = req.headers.get("x-cron-secret")
  const expected = process.env.CRON_SECRET || process.env.NEXT_PUBLIC_ADMIN_PIN
  if (expected && secret !== expected) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  try {
    const result = await refreshSkuCache()
    return NextResponse.json({ ok: true, ...result })
  } catch (err: any) {
    console.error("[cron/eload-sku]", err.message)
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 })
  }
}
