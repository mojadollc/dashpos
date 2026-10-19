import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") || ""
  const subs = await prisma.customerSubscription.findMany({
    where: { OR: [{ externalId: id }, { ownerEmail: id }] },
    orderBy: { createdAt: "desc" },
    select: { id: true, externalId: true, ownerEmail: true, status: true, tier: true, notes: true, createdAt: true },
  })
  const users = await prisma.storeUser.findMany({
    where: { externalId: id },
    select: { id: true, externalId: true, role: true, isActive: true, username: true },
  })
  return NextResponse.json({ subs, users })
}

export async function POST(req: NextRequest) {
  const body = await req.json()
  const { secret, id, bulkFix, tierFix, externalId } = body

  if (secret !== "payroo-fix-2024") return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  // Downgrade a specific store back to basic tier
  if (tierFix && externalId) {
    const basicPlan = await prisma.subscriptionPlan.findFirst({ where: { tier: "basic" } })
    const updated = await prisma.customerSubscription.update({
      where: { externalId },
      data: {
        tier: "basic",
        planId: basicPlan?.id ?? null,
        features: (basicPlan?.features ?? {}) as any,
        notes: "tier corrected back to basic - upgrade was abandoned",
      },
    })
    return NextResponse.json({ ok: true, updated })
  }

  // Bulk-fix all pending subs that have an owner storeUser
  if (bulkFix) {
    const pendingSubs = await prisma.customerSubscription.findMany({
      where: { status: "pending" },
      select: { id: true, externalId: true },
    })
    const corrupted: string[] = []
    for (const sub of pendingSubs) {
      if (!/^\d+$/.test(sub.externalId)) continue
      const owner = await prisma.storeUser.findFirst({
        where: { externalId: sub.externalId, role: "owner", isActive: true },
      })
      if (owner) corrupted.push(sub.id)
    }
    if (corrupted.length === 0) return NextResponse.json({ ok: true, fixed: 0 })
    const now = new Date()
    await prisma.customerSubscription.updateMany({
      where: { id: { in: corrupted } },
      data: {
        status: "active",
        xenditPaymentStatus: "PAID",
        startDate: now,
        endDate: new Date(new Date(now).setFullYear(now.getFullYear() + 1)),
        notes: "bulk-restored - was corrupted pending",
      },
    })
    return NextResponse.json({ ok: true, fixed: corrupted.length, ids: corrupted })
  }

  // Single record restore to active
  const updated = await prisma.customerSubscription.update({
    where: { id },
    data: {
      status: "active",
      xenditPaymentStatus: "PAID",
      startDate: new Date(),
      endDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)),
      notes: "manually restored - was corrupted pending",
    },
  })
  return NextResponse.json({ ok: true, updated })
}
