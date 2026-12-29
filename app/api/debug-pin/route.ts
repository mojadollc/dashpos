import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

export async function GET(req: NextRequest) {
  const adminPin = req.nextUrl.searchParams.get("adminPin")
  if (adminPin !== process.env.NEXT_PUBLIC_ADMIN_PIN) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const storeId = req.nextUrl.searchParams.get("storeId")
  const email   = req.nextUrl.searchParams.get("email")
  const all     = req.nextUrl.searchParams.get("all")

  // Check ALL stores — find subscriptions with missing owner rows
  if (all) {
    const subs = await prisma.customerSubscription.findMany({
      select: { externalId: true, ownerEmail: true, ownerName: true, status: true, parentExternalId: true },
      orderBy: { createdAt: "asc" },
    })
    const allExternalIds = subs.map(s => s.externalId)
    const owners = await prisma.storeUser.findMany({
      where: { externalId: { in: allExternalIds }, role: "owner" },
      select: { id: true, externalId: true, name: true, pin: true, isActive: true },
    }).catch(() => [] as any[])
    const ownerMap = new Map(owners.map((o: any) => [o.externalId, o]))
    const report = subs.map(s => ({
      externalId: s.externalId,
      ownerEmail: s.ownerEmail,
      ownerName: s.ownerName,
      status: s.status,
      isBranch: !!s.parentExternalId,
      hasOwnerRow: ownerMap.has(s.externalId),
      ownerRow: ownerMap.get(s.externalId) ?? null,
    }))
    const missing = report.filter(r => !r.hasOwnerRow)
    return NextResponse.json({ total: subs.length, missingOwnerRow: missing.length, missing, all: report })
  }

  // Look up by email — shows ALL owner rows across all branches
  if (email) {
    const subs = await prisma.customerSubscription.findMany({
      where: { ownerEmail: email.toLowerCase().trim() },
      select: { externalId: true, ownerEmail: true, status: true, parentExternalId: true },
    })
    const allOwners = await prisma.storeUser.findMany({
      where: { username: { in: subs.map(s => s.externalId) } },
    }).catch(() => [])
    // Get all owner rows where externalId is any of the subs
    const owners = await prisma.storeUser.findMany({
      where: { externalId: { in: subs.map(s => s.externalId) }, role: "owner" },
      select: { id: true, externalId: true, mainExternalId: true, name: true, pin: true, isActive: true, updatedAt: true },
    }).catch(() => prisma.storeUser.findMany({
      where: { externalId: { in: subs.map(s => s.externalId) }, role: "owner" },
      select: { id: true, externalId: true, name: true, pin: true, isActive: true, updatedAt: true },
    }))
    return NextResponse.json({ subs, owners })
  }

  if (!storeId) return NextResponse.json({ error: "Missing storeId or email" }, { status: 400 })

  const owners = await prisma.storeUser.findMany({
    where: { externalId: storeId, role: "owner" },
    select: { id: true, externalId: true, mainExternalId: true, name: true, pin: true, isActive: true, updatedAt: true },
  }).catch(() => prisma.storeUser.findMany({
    where: { externalId: storeId, role: "owner" },
    select: { id: true, externalId: true, name: true, pin: true, isActive: true, updatedAt: true },
  }))

  const sub = await prisma.customerSubscription.findFirst({
    where: { externalId: storeId },
    select: { externalId: true, ownerEmail: true, status: true, parentExternalId: true },
  })

  return NextResponse.json({ owners, sub })
}
