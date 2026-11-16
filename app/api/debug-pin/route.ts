import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

// TEMPORARY DEBUG ROUTE — DELETE AFTER FIXING
// Usage: GET /api/debug-pin?storeId=XXXXX&adminPin=superadmin2024
export async function GET(req: NextRequest) {
  const adminPin = req.nextUrl.searchParams.get("adminPin")
  if (adminPin !== process.env.NEXT_PUBLIC_ADMIN_PIN) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const storeId = req.nextUrl.searchParams.get("storeId")
  if (!storeId) return NextResponse.json({ error: "Missing storeId" }, { status: 400 })

  const owners = await prisma.storeUser.findMany({
    where: { externalId: storeId, role: "owner" },
    select: { id: true, externalId: true, name: true, pin: true, isActive: true, updatedAt: true },
  })

  const sub = await prisma.customerSubscription.findFirst({
    where: { externalId: storeId },
    select: { externalId: true, ownerEmail: true, status: true },
  })

  return NextResponse.json({ owners, sub })
}
