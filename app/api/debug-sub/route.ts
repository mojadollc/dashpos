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
