import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

// GET /api/cashier-shifts?storeId=xxx&date=YYYY-MM-DD&userId=xxx
// Returns shift history for a store. Optionally filter by date or userId.
export async function GET(req: NextRequest) {
  const storeId    = req.nextUrl.searchParams.get("storeId")
  const mainStoreId = req.nextUrl.searchParams.get("mainStoreId")
  const userId     = req.nextUrl.searchParams.get("userId")
  const date       = req.nextUrl.searchParams.get("date") // YYYY-MM-DD
  const activeOnly = req.nextUrl.searchParams.get("active") === "1"

  if (!storeId && !mainStoreId) {
    return NextResponse.json({ error: "Missing storeId or mainStoreId" }, { status: 400 })
  }

  const where: any = {}
  if (mainStoreId) where.mainStoreId = mainStoreId
  else where.storeId = storeId
  if (userId) where.userId = userId
  if (activeOnly) where.logoutAt = null

  if (date) {
    // Filter shifts that started on this date (PH time = UTC+8)
    const start = new Date(`${date}T00:00:00+08:00`)
    const end   = new Date(`${date}T23:59:59+08:00`)
    where.loginAt = { gte: start, lte: end }
  }

  const shifts = await prisma.cashierShift.findMany({
    where,
    orderBy: { loginAt: "desc" },
    take: 200,
  })

  return NextResponse.json({ data: shifts.map(s => ({
    ...s,
    loginAt:  s.loginAt.toISOString(),
    logoutAt: s.logoutAt?.toISOString() ?? null,
  })) })
}

// POST /api/cashier-shifts — record login (open shift)
// Body: { userId, userName, storeId, mainStoreId, deviceInfo?, ipAddress? }
export async function POST(req: NextRequest) {
  try {
    const { userId, userName, storeId, mainStoreId, deviceInfo, ipAddress } = await req.json()
    if (!userId || !storeId || !mainStoreId) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    // Close any previously open shift for this user (safety net — handles crash/no-logout)
    const openShift = await prisma.cashierShift.findFirst({
      where: { userId, logoutAt: null },
      orderBy: { loginAt: "desc" },
    })
    if (openShift) {
      const now = new Date()
      const durationMinutes = Math.round((now.getTime() - openShift.loginAt.getTime()) / 60000)
      await prisma.cashierShift.update({
        where: { id: openShift.id },
        data: { logoutAt: now, durationMinutes },
      })
    }

    const shift = await prisma.cashierShift.create({
      data: { userId, userName, storeId, mainStoreId, deviceInfo: deviceInfo ?? null, ipAddress: ipAddress ?? null },
    })

    return NextResponse.json({ data: { ...shift, loginAt: shift.loginAt.toISOString(), logoutAt: null } })
  } catch (err: any) {
    console.error("cashier-shifts POST error:", err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// PATCH /api/cashier-shifts — record logout (close shift)
// Body: { userId } — closes the most recent open shift for this user
export async function PATCH(req: NextRequest) {
  try {
    const { userId, shiftId } = await req.json()
    if (!userId && !shiftId) {
      return NextResponse.json({ error: "Missing userId or shiftId" }, { status: 400 })
    }

    const where = shiftId
      ? { id: shiftId }
      : { userId, logoutAt: null }

    const openShift = await prisma.cashierShift.findFirst({
      where: shiftId ? { id: shiftId } : { userId, logoutAt: null },
      orderBy: { loginAt: "desc" },
    })

    if (!openShift) {
      return NextResponse.json({ data: null }) // already closed — not an error
    }

    const now = new Date()
    const durationMinutes = Math.round((now.getTime() - openShift.loginAt.getTime()) / 60000)

    const updated = await prisma.cashierShift.update({
      where: { id: openShift.id },
      data: { logoutAt: now, durationMinutes },
    })

    return NextResponse.json({ data: {
      ...updated,
      loginAt:  updated.loginAt.toISOString(),
      logoutAt: updated.logoutAt?.toISOString() ?? null,
    }})
  } catch (err: any) {
    console.error("cashier-shifts PATCH error:", err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
