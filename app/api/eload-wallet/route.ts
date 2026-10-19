import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

const ADMIN_ID = "__admin__"
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || ""

async function getPaymongoKey(): Promise<string> {
  try {
    const row = await (prisma as any).adminConfig.findUnique({ where: { id: ADMIN_ID } })
    const cfg = (row?.config ?? {}) as Record<string, string>
    return cfg.paymongo_secret_key || process.env.PAYMONGO_SECRET_KEY || ""
  } catch {
    return process.env.PAYMONGO_SECRET_KEY || ""
  }
}

// GET /api/eload-wallet?storeId=xxx  — returns balance
export async function GET(req: NextRequest) {
  const storeId = req.nextUrl.searchParams.get("storeId")
  if (!storeId) return NextResponse.json({ error: "Missing storeId" }, { status: 400 })

  const wallet = await prisma.eloadWallet.upsert({
    where: { storeId },
    create: { storeId, balance: 0 },
    update: {},
  })

  return NextResponse.json({ balance: wallet.balance })
}

// POST /api/eload-wallet  — create PayMongo payment link for topup
export async function POST(req: NextRequest) {
  const { storeId, amount } = await req.json()
  if (!storeId || !amount || amount < 50)
    return NextResponse.json({ error: "Minimum top-up is ₱50" }, { status: 400 })

  const secret = await getPaymongoKey()
  if (!secret)
    return NextResponse.json({ error: "PayMongo key not configured" }, { status: 500 })

  const auth = "Basic " + Buffer.from(secret + ":").toString("base64")

  // Create a PayMongo payment link
  const pmRes = await fetch("https://api.paymongo.com/v1/links", {
    method: "POST",
    headers: { Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify({
      data: {
        attributes: {
          amount: Math.round(amount * 100), // centavos
          description: `E-Load Wallet Top-up · Store ${storeId}`,
          remarks: `eload_topup:${storeId}`,
        },
      },
    }),
  })

  const pmData = await pmRes.json()
  if (!pmRes.ok) {
    const msg = pmData?.errors?.[0]?.detail ?? "PayMongo error"
    return NextResponse.json({ error: msg }, { status: 400 })
  }

  const linkId = pmData.data?.id as string
  const checkoutUrl = pmData.data?.attributes?.checkout_url as string

  // Ensure wallet row exists
  await prisma.eloadWallet.upsert({
    where: { storeId },
    create: { storeId, balance: 0 },
    update: {},
  })

  // Record pending topup
  await prisma.eloadTopup.create({
    data: { storeId, amount, paymongoId: linkId, paymongoLinkUrl: checkoutUrl, status: "pending" },
  })

  return NextResponse.json({ checkoutUrl, linkId })
}
