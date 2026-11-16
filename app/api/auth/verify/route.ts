import { NextRequest, NextResponse } from "next/server"
import { getSessionUser, touchSession } from "@/lib/session"
import { prisma } from "@/lib/db/client"

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")
  const id    = req.nextUrl.searchParams.get("id")

  // Token-based verify — primary path used by all clients
  if (token) {
    const user = await getSessionUser(token)
    if (!user) {
      return NextResponse.json({ valid: false }, { headers: { "Cache-Control": "no-store" } })
    }
    // Slide the TTL so active users never get kicked
    await touchSession(token)
    return NextResponse.json(
      { valid: true, user: { ...user, updatedAt: user.updatedAt.toISOString() } },
      { headers: { "Cache-Control": "no-store" } }
    )
  }

  // Legacy id-based verify (older clients)
  if (id) {
    const user = await prisma.storeUser.findUnique({
      where: { id },
      select: { updatedAt: true, isActive: true },
    })
    if (!user) return NextResponse.json({ valid: false })
    return NextResponse.json(
      { valid: user.isActive, ts: user.updatedAt.getTime() },
      { headers: { "Cache-Control": "no-store" } }
    )
  }

  return NextResponse.json({ valid: false }, { status: 400 })
}
