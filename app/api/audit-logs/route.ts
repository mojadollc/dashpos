import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

// GET /api/audit-logs?storeId=&limit=50&action=void_sale
export async function GET(req: NextRequest) {
  try {
    const storeId = req.nextUrl.searchParams.get("storeId")
    if (!storeId) return NextResponse.json({ error: "Missing storeId" }, { status: 400 })

    const action = req.nextUrl.searchParams.get("action")
    const limit = Math.min(Number(req.nextUrl.searchParams.get("limit") ?? 100), 500)

    const logs = await prisma.auditLog.findMany({
      where: { storeId, ...(action ? { action } : {}) },
      orderBy: { createdAt: "desc" },
      take: limit,
    })

    return NextResponse.json({ data: logs })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// POST /api/audit-logs
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { storeId, userId, userName, action, entity, entityId, meta } = body

    if (!storeId || !userId || !action || !entity) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    const log = await prisma.auditLog.create({
      data: { storeId, userId, userName: userName ?? "", action, entity, entityId, meta },
    })

    return NextResponse.json({ data: log })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
