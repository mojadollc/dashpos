import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

export async function GET(req: NextRequest) {
  const affiliateId = req.nextUrl.searchParams.get("affiliateId")
  if (!affiliateId) return NextResponse.json({ error: "Missing affiliateId" }, { status: 400 })
  const items = await prisma.affiliateEarning.findMany({ where: { affiliateId }, orderBy: { createdAt: "desc" } })
  return NextResponse.json({ data: items })
}

// Credit an affiliate commission when a referral subscribes
export async function POST(req: NextRequest) {
  try {
    const { referralCode, referredEmail, referredStoreName, planName, planPrice } = await req.json()
    if (!referralCode) return NextResponse.json({ error: "Missing referralCode" }, { status: 400 })

    const affiliate = await prisma.affiliate.findFirst({ where: { referralCode, isActive: true } })
    if (!affiliate) return NextResponse.json({ error: "Affiliate not found" }, { status: 404 })

    const COMMISSION = 150
    await prisma.$transaction(async (tx) => {
      await tx.affiliateEarning.create({
        data: {
          affiliateId: affiliate.id,
          referralCode,
          referredEmail,
          referredStoreName,
          planName,
          planPrice: planPrice ?? 0,
          commission: COMMISSION,
        },
      })
      await tx.affiliate.update({
        where: { id: affiliate.id },
        data: {
          walletBalance: { increment: COMMISSION },
          totalEarned: { increment: COMMISSION },
          totalReferrals: { increment: 1 },
        },
      })
    })

    return NextResponse.json({ ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
