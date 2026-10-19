import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

export async function GET() {
  const data = await prisma.affiliateWithdrawal.findMany({ orderBy: { createdAt: "desc" } })
  return NextResponse.json({ data })
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { id, status, notes, affiliateId, amount } = body

    // ── Create new withdrawal request (no id) ──────────────────────────────
    if (!id) {
      const { affiliateId: aId, affiliateName, affiliateEmail, paymentMethod, accountNumber, accountName } = body
      if (!aId || !amount || !accountNumber || !accountName) {
        return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
      }
      const withdrawal = await prisma.affiliateWithdrawal.create({
        data: {
          affiliateId: aId,
          affiliateName: affiliateName ?? "",
          affiliateEmail: affiliateEmail ?? "",
          amount,
          paymentMethod: paymentMethod ?? "gcash",
          accountNumber,
          accountName,
          status: "pending",
        },
      })
      // Deduct from wallet immediately (hold funds)
      await prisma.affiliate.update({
        where: { id: aId },
        data: { walletBalance: { decrement: amount } },
      })
      return NextResponse.json({ data: withdrawal })
    }

    // ── Approve / reject existing withdrawal (admin action) ────────────────
    const existing = await prisma.affiliateWithdrawal.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: "Withdrawal not found" }, { status: 404 })

    await prisma.affiliateWithdrawal.update({ where: { id }, data: { status, notes: notes || "" } })

    if (status === "approved") {
      await prisma.affiliate.update({
        where: { id: affiliateId ?? existing.affiliateId },
        data: { totalWithdrawn: { increment: amount ?? existing.amount } },
      })
    } else if (status === "rejected") {
      // Refund the held amount back to wallet
      await prisma.affiliate.update({
        where: { id: affiliateId ?? existing.affiliateId },
        data: { walletBalance: { increment: amount ?? existing.amount } },
      })
    }

    return NextResponse.json({ ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
