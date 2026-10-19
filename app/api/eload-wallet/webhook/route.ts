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
  if (type !== "link.payment.paid") return NextResponse.json({ ok: true })

  const linkId = event?.data?.attributes?.data?.attributes?.links?.[0]?.id as string | undefined
  if (!linkId) return NextResponse.json({ ok: true })

  // ── 1. E-Load topup ──────────────────────────────────────────────────────
  const topup = await prisma.eloadTopup.findUnique({ where: { paymongoId: linkId } })
  if (topup && topup.status !== "paid") {
    await prisma.$transaction([
      prisma.eloadWallet.upsert({
        where: { storeId: topup.storeId },
        create: { storeId: topup.storeId, balance: topup.amount },
        update: { balance: { increment: topup.amount } },
      }),
      prisma.eloadTopup.update({ where: { id: topup.id }, data: { status: "paid" } }),
    ])
    return NextResponse.json({ ok: true })
  }

  // ── 2. Subscription upgrade payment ──────────────────────────────────────
  const sub = await prisma.customerSubscription.findFirst({ where: { xenditInvoiceId: linkId } })
  if (sub && sub.status !== "active") {
    const now = new Date()
    const endDate = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate())

    // Check if this is an upgrade (notes contains upgrade_for:externalId)
    const upgradeMatch = sub.notes?.match(/upgrade_for:(.+)/)
    const targetExternalId = upgradeMatch ? upgradeMatch[1].trim() : sub.externalId

    await prisma.$transaction(async (tx) => {
      if (upgradeMatch) {
        // Upgrade: update the original active subscription with new plan/tier
        await tx.customerSubscription.updateMany({
          where: { externalId: targetExternalId },
          data: { planId: sub.planId, tier: sub.tier, features: sub.features as any, status: "active", xenditPaymentStatus: "PAID", startDate: now, endDate },
        })
        // Remove the temporary pending record
        await tx.customerSubscription.delete({ where: { id: sub.id } })
      } else {
        // New subscription
        await tx.customerSubscription.update({
          where: { id: sub.id },
          data: { status: "active", xenditPaymentStatus: "PAID", startDate: now, endDate },
        })
        const existingOwner = await tx.storeUser.findFirst({ where: { externalId: sub.externalId, role: "owner" } })
        if (!existingOwner) {
          const ownerPin = String(Math.floor(100000 + Math.random() * 900000))
          const username = sub.ownerName.trim().split(" ")[0].toLowerCase().replace(/[^a-z0-9]/g, "")
          await tx.storeUser.create({
            data: { externalId: sub.externalId, name: sub.ownerName, username, pin: ownerPin, role: "owner", isActive: true },
          })
        }
      }
    })

    // Send welcome/upgrade email
    try {
      const plan = sub.planId ? await prisma.subscriptionPlan.findUnique({ where: { id: sub.planId } }) : null
      await fetch(`${process.env.NEXT_PUBLIC_APP_URL}/api/send-welcome`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName: sub.ownerName, ownerEmail: sub.ownerEmail, storeName: sub.storeName,
          storeId: targetExternalId, planName: plan?.name ?? "Gold", planPrice: plan?.price ?? 0,
          appUrl: process.env.NEXT_PUBLIC_APP_URL,
        }),
      })
    } catch {}
  }

  return NextResponse.json({ ok: true })
}
