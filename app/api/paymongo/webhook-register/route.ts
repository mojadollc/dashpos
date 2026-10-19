import { NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

const PAYMONGO_BASE = "https://api.paymongo.com"
const ADMIN_ID = "__admin__"

async function getConfig(): Promise<{ secret: string; appUrl: string }> {
  try {
    const row = await (prisma as any).adminConfig.findUnique({ where: { id: ADMIN_ID } })
    const cfg = (row?.config ?? {}) as Record<string, string>
    return {
      secret: cfg.paymongo_secret_key || process.env.PAYMONGO_SECRET_KEY || "",
      appUrl: process.env.NEXT_PUBLIC_APP_URL || "",
    }
  } catch {
    return {
      secret: process.env.PAYMONGO_SECRET_KEY || "",
      appUrl: process.env.NEXT_PUBLIC_APP_URL || "",
    }
  }
}

const auth = (secret: string) =>
  "Basic " + Buffer.from(secret + ":").toString("base64")

async function saveToDB(webhookId: string, webhookSecret: string) {
  try {
    const row = await (prisma as any).adminConfig.findUnique({ where: { id: ADMIN_ID } })
    const existing = (row?.config ?? {}) as Record<string, string>
    await (prisma as any).adminConfig.upsert({
      where: { id: ADMIN_ID },
      create: { id: ADMIN_ID, config: { ...existing, paymongo_webhook_id: webhookId, paymongo_webhook_secret: webhookSecret } },
      update: { config: { ...existing, paymongo_webhook_id: webhookId, paymongo_webhook_secret: webhookSecret } },
    })
  } catch {}
}

// GET — check current webhook registration status
export async function GET() {
  try {
    const { secret, appUrl } = await getConfig()
    if (!secret) return NextResponse.json({ error: "PayMongo secret key not configured" }, { status: 400 })

    const targetUrl = `${appUrl}/api/eload-wallet/webhook`

    const res = await fetch(`${PAYMONGO_BASE}/v1/webhooks`, {
      headers: { Authorization: auth(secret) },
    })
    const data = await res.json()
    if (!res.ok) return NextResponse.json({ error: data?.errors?.[0]?.detail ?? "Failed to list webhooks" }, { status: res.status })

    const webhooks: any[] = data?.data ?? []
    const existing = webhooks.find(w => w.attributes?.url === targetUrl && w.attributes?.status === "enabled")

    // Also read stored webhook ID from DB
    const row = await (prisma as any).adminConfig.findUnique({ where: { id: ADMIN_ID } }).catch(() => null)
    const cfg = (row?.config ?? {}) as Record<string, string>

    return NextResponse.json({
      registered: !!existing,
      webhookId: existing?.id ?? cfg.paymongo_webhook_id ?? null,
      targetUrl,
      allWebhooks: webhooks.map(w => ({
        id: w.id,
        url: w.attributes?.url,
        status: w.attributes?.status,
        events: w.attributes?.events,
      })),
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// POST — register (or re-register) the webhook
export async function POST() {
  try {
    const { secret, appUrl } = await getConfig()
    if (!secret) return NextResponse.json({ error: "PayMongo secret key not configured" }, { status: 400 })
    if (!appUrl) return NextResponse.json({ error: "NEXT_PUBLIC_APP_URL not configured" }, { status: 400 })

    const targetUrl = `${appUrl}/api/eload-wallet/webhook`

    // List existing webhooks
    const listRes = await fetch(`${PAYMONGO_BASE}/v1/webhooks`, {
      headers: { Authorization: auth(secret) },
    })
    const listData = await listRes.json()
    const webhooks: any[] = listData?.data ?? []

    // Check if already registered and enabled
    const existing = webhooks.find(w => w.attributes?.url === targetUrl && w.attributes?.status === "enabled")
    if (existing) {
      const whSecret = existing.attributes?.secret_key ?? ""
      await saveToDB(existing.id, whSecret)
      return NextResponse.json({ ok: true, reused: true, webhookId: existing.id, message: "Webhook already registered and active" })
    }

    // Disable any stale webhooks pointing to the same URL
    const stale = webhooks.filter(w => w.attributes?.url === targetUrl && w.attributes?.status !== "enabled")
    for (const w of stale) {
      await fetch(`${PAYMONGO_BASE}/v1/webhooks/${w.id}/disable`, {
        method: "POST",
        headers: { Authorization: auth(secret) },
      }).catch(() => {})
    }

    // Create new webhook
    const createRes = await fetch(`${PAYMONGO_BASE}/v1/webhooks`, {
      method: "POST",
      headers: { Authorization: auth(secret), "Content-Type": "application/json" },
      body: JSON.stringify({
        data: {
          attributes: {
            url: targetUrl,
            events: ["link.payment.paid", "payment.paid", "payment.failed"],
          },
        },
      }),
    })

    const createData = await createRes.json()
    if (!createRes.ok) {
      const errDetail = createData?.errors?.[0]?.detail ?? "Failed to create webhook"
      return NextResponse.json({ error: errDetail }, { status: createRes.status })
    }

    const webhookId = createData?.data?.id ?? ""
    const webhookSecret = createData?.data?.attributes?.secret_key ?? ""

    // Persist to DB so it survives PM2 restarts
    await saveToDB(webhookId, webhookSecret)

    return NextResponse.json({ ok: true, reused: false, webhookId, message: "Webhook registered successfully" })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
