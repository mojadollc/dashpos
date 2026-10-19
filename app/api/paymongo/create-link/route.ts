import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

const ADMIN_ID = "__admin__"

async function getSecret(): Promise<string> {
  try {
    const row = await (prisma as any).adminConfig.findUnique({ where: { id: ADMIN_ID } })
    const cfg = (row?.config ?? {}) as Record<string, string>
    return cfg.paymongo_secret_key || process.env.PAYMONGO_SECRET_KEY || ""
  } catch {
    return process.env.PAYMONGO_SECRET_KEY || ""
  }
}

export async function POST(req: NextRequest) {
  try {
    const { planId, planName, planPrice, ownerName, ownerEmail, storeName, phone, businessType, referralCode, externalId: existingExtId } = await req.json()

    if (!planId || !planName || planPrice === undefined || !ownerName || !ownerEmail || !storeName) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    const secret = await getSecret()
    if (!secret) return NextResponse.json({ error: "PayMongo not configured" }, { status: 500 })

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
    const externalId = existingExtId || String(Math.floor(100000 + Math.random() * 900000))

    const plan = await prisma.subscriptionPlan.findUnique({ where: { id: planId } })
    const planTier = (plan?.tier ?? "basic") as any
    const planFeatures = (plan?.features ?? {}) as any

    // Check if this externalId already has an ACTIVE subscription — never overwrite it
    const activeSub = await prisma.customerSubscription.findFirst({
      where: { externalId, status: "active" },
    })

    // For upgrades: use a separate pending record keyed by linkId, not externalId
    // Reuse existing pending link for same externalId + plan
    const existingPending = await prisma.customerSubscription.findFirst({
      where: { externalId, planId, status: "pending" },
    })
    if (existingPending?.xenditPaymentUrl) {
      return NextResponse.json({ paymentUrl: existingPending.xenditPaymentUrl, externalId })
    }

    // Create PayMongo payment link
    const pmRes = await fetch("https://api.paymongo.com/v1/links", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Basic " + Buffer.from(secret + ":").toString("base64"),
      },
      body: JSON.stringify({
        data: {
          attributes: {
            amount: Math.round(planPrice * 100),
            description: `${planName} Plan — Monthly Subscription`,
            remarks: `Store: ${storeName} | Email: ${ownerEmail}`,
            redirect: {
              success: `${appUrl}/payment/success?ext=${externalId}`,
              failed: `${appUrl}/payment/failed?ext=${externalId}`,
            },
          },
        },
      }),
    })

    if (!pmRes.ok) {
      const err = await pmRes.json()
      return NextResponse.json({ error: err.errors?.[0]?.detail || "Failed to create payment link" }, { status: 502 })
    }

    const pmData = await pmRes.json()
    const paymentUrl = pmData.data?.attributes?.checkout_url
    const linkId = pmData.data?.id

    if (!paymentUrl) return NextResponse.json({ error: "No payment URL returned" }, { status: 502 })

    if (activeSub) {
      // Upgrade flow: store pending record separately, keyed by linkId so webhook can find it
      // Do NOT touch the active subscription record
      await prisma.customerSubscription.create({
        data: {
          externalId: linkId, // temporary key — webhook will update the real externalId
          ownerName,
          ownerEmail,
          storeName,
          businessType: businessType || "retail",
          phone: phone || "",
          planId,
          tier: planTier,
          features: planFeatures,
          status: "pending",
          xenditInvoiceId: linkId,
          xenditPaymentStatus: "PENDING",
          xenditPaymentUrl: paymentUrl,
          referralCode: referralCode || "",
          notes: `upgrade_for:${externalId}`,
        },
      })
    } else {
      // New subscription
      await prisma.customerSubscription.create({
        data: {
          externalId,
          ownerName,
          ownerEmail,
          storeName,
          businessType: businessType || "retail",
          phone: phone || "",
          planId,
          tier: planTier,
          features: planFeatures,
          status: "pending",
          xenditInvoiceId: linkId,
          xenditPaymentStatus: "PENDING",
          xenditPaymentUrl: paymentUrl,
          referralCode: referralCode || "",
          notes: `PayMongo link: ${linkId}`,
        },
      })
    }

    return NextResponse.json({ paymentUrl, externalId, linkId })
  } catch (err) {
    console.error("paymongo create-link error:", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
