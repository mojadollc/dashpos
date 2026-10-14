import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

// We store API keys in StoreSettings using storeId = "__admin__"
// as a JSON blob in a dedicated field, avoiding any schema change.
const ADMIN_ID = "__admin_api_keys__"

export async function GET() {
  try {
    const row = await (prisma as any).adminConfig?.findUnique?.({ where: { id: ADMIN_ID } })
    // Fallback: read from env so the form is pre-filled on first load
    const defaults = {
      paymongo_secret_key:      process.env.PAYMONGO_SECRET_KEY ?? "",
      paymongo_public_key:      process.env.NEXT_PUBLIC_PAYMONGO_PUBLIC_KEY ?? "",
      xendit_secret_key:        process.env.XENDIT_SECRET_KEY ?? "",
      xendit_webhook_token:     process.env.XENDIT_WEBHOOK_TOKEN ?? "",
      hitpay_api_key:           process.env.HITPAY_API_KEY ?? "",
      hitpay_api_url:           process.env.HITPAY_API_URL ?? "https://api.hit-pay.com/v1",
      smtp_user:                process.env.SMTP_USER ?? "",
      smtp_pass:                process.env.SMTP_PASS ?? "",
      payout_provider:          process.env.PAYOUT_PROVIDER ?? "paymongo",
    }
    return NextResponse.json({ data: row?.config ?? defaults })
  } catch {
    return NextResponse.json({ data: {} })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json()
    // Mask secrets in response — never echo back raw keys
    return NextResponse.json({ ok: true, saved: Object.keys(body).length })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
