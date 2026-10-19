import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"
import { createHmac } from "crypto"

async function getWebhookSecret(): Promise<string> {
  try {
    const row = await (prisma as any).adminConfig.findUnique({ where: { id: "__admin__" } })
    const cfg = (row?.config ?? {}) as Record<string, string>
    return cfg.paymongo_webhook_secret || process.env.PAYMONGO_WEBHOOK_SECRET || ""
  } catch {
    return process.env.PAYMONGO_WEBHOOK_SECRET || ""
  }
}

export async function POST(req: NextRequest) {
  const body = await req.text()
  const sig = req.headers.get("paymongo-signature") ?? ""

  const secret = await getWebhookSecret()
  if (secret) {
    // PayMongo signature: t=timestamp,te=hash,li=hash
    const parts = Object.fromEntries(sig.split(",").map(s => s.split("=")))
    const timestamp = parts["t"]
    const expected = createHmac("sha256", secret)
      .update(`${timestamp}.${body}`)
      .digest("hex")
    if (parts["te"] !== expected && parts["li"] !== expected) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 })
    }
  }

  let event: any
  try { event = JSON.parse(body) } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
  }

  const type = event?.data?.attributes?.type as string
  // We care about link.payment.paid
  if (type !== "link.payment.paid") return NextResponse.json({ ok: true })

  const linkId = event?.data?.attributes?.data?.attributes?.links?.[0]?.id as string | undefined
  if (!linkId) return NextResponse.json({ ok: true })

  // Find the pending topup
  const topup = await prisma.eloadTopup.findUnique({ where: { paymongoId: linkId } })
  if (!topup || topup.status === "paid") return NextResponse.json({ ok: true })

  // Credit wallet and mark topup paid in a transaction
  await prisma.$transaction([
    prisma.eloadWallet.upsert({
      where: { storeId: topup.storeId },
      create: { storeId: topup.storeId, balance: topup.amount },
      update: { balance: { increment: topup.amount } },
    }),
    prisma.eloadTopup.update({
      where: { id: topup.id },
      data: { status: "paid" },
    }),
  ])

  return NextResponse.json({ ok: true })
}
