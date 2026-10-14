import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

const ADMIN_ID = "__admin__"

// Env fallbacks shown on first load before any keys are saved
function envDefaults() {
  return {
    paymongo_secret_key:     process.env.PAYMONGO_SECRET_KEY        ?? "",
    paymongo_public_key:     process.env.NEXT_PUBLIC_PAYMONGO_PUBLIC_KEY ?? "",
    paymongo_wallet_account: process.env.PAYMONGO_WALLET_ACCOUNT    ?? "",
    paymongo_wallet_name:    process.env.PAYMONGO_WALLET_NAME        ?? "",
    xendit_secret_key:       process.env.XENDIT_SECRET_KEY           ?? "",
    xendit_webhook_token:    process.env.XENDIT_WEBHOOK_TOKEN        ?? "",
    hitpay_api_key:          process.env.HITPAY_API_KEY              ?? "",
    hitpay_api_url:          process.env.HITPAY_API_URL              ?? "https://api.hit-pay.com/v1",
    smtp_user:               process.env.SMTP_USER                   ?? "",
    smtp_pass:               process.env.SMTP_PASS                   ?? "",
    payout_provider:         process.env.PAYOUT_PROVIDER             ?? "xendit",
  }
}

export async function GET() {
  try {
    const row = await (prisma as any).adminConfig.findUnique({ where: { id: ADMIN_ID } })
    if (row?.config && Object.keys(row.config).length > 0) {
      // Merge: DB values take priority, fill any missing keys from env
      const merged = { ...envDefaults(), ...(row.config as Record<string, string>) }
      return NextResponse.json({ data: merged })
    }
    // No DB row yet — return env defaults
    return NextResponse.json({ data: envDefaults() })
  } catch (err: any) {
    return NextResponse.json({ data: envDefaults() })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const incoming = await req.json() as Record<string, string>

    // Load existing config first so we do a proper merge (don't wipe other keys)
    const existing = await (prisma as any).adminConfig.findUnique({ where: { id: ADMIN_ID } })
    const current  = (existing?.config ?? {}) as Record<string, string>
    const merged   = { ...current, ...incoming }

    await (prisma as any).adminConfig.upsert({
      where:  { id: ADMIN_ID },
      create: { id: ADMIN_ID, config: merged },
      update: { config: merged },
    })

    // Also update runtime env vars so the running process picks them up immediately
    // without needing a restart for the current request cycle
    const envMap: Record<string, string> = {
      paymongo_secret_key:  "PAYMONGO_SECRET_KEY",
      paymongo_public_key:  "NEXT_PUBLIC_PAYMONGO_PUBLIC_KEY",
      xendit_secret_key:    "XENDIT_SECRET_KEY",
      xendit_webhook_token: "XENDIT_WEBHOOK_TOKEN",
      hitpay_api_key:       "HITPAY_API_KEY",
      hitpay_api_url:       "HITPAY_API_URL",
      smtp_user:            "SMTP_USER",
      smtp_pass:            "SMTP_PASS",
      payout_provider:      "PAYOUT_PROVIDER",
    }
    for (const [field, envKey] of Object.entries(envMap)) {
      if (incoming[field] !== undefined) process.env[envKey] = incoming[field]
    }

    return NextResponse.json({ ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
