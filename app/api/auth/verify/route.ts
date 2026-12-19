import { NextRequest, NextResponse } from "next/server"
import { getSessionUser, touchSession } from "@/lib/session"
import { prisma } from "@/lib/db/client"

const NO_CACHE = { "Cache-Control": "no-store" }

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")
  const id    = req.nextUrl.searchParams.get("id")

  // Token-based verify — primary path used by all clients
  if (token) {
    const user = await getSessionUser(token)

    // undefined = DB error — return 503 so the client stays logged in
    if (user === undefined) {
      return NextResponse.json({ error: "server_error" }, { status: 503, headers: NO_CACHE })
    }

    // null = session genuinely invalid/expired
    if (user === null) {
      return NextResponse.json({ valid: false }, { headers: NO_CACHE })
    }

    // Valid session — slide the TTL so active users never get kicked
    await touchSession(token)
    return NextResponse.json(
      { valid: true, user: { ...user, updatedAt: user.updatedAt.toISOString() } },
      { headers: NO_CACHE }
    )
  }

  // Legacy id-based verify (older clients)
  if (id) {
    try {
      const user = await prisma.storeUser.findUnique({
        where: { id },
        select: { updatedAt: true, isActive: true },
      })
      if (!user) return NextResponse.json({ valid: false }, { headers: NO_CACHE })
      return NextResponse.json(
        { valid: user.isActive, ts: user.updatedAt.getTime() },
        { headers: NO_CACHE }
      )
    } catch {
      return NextResponse.json({ error: "server_error" }, { status: 503, headers: NO_CACHE })
    }
  }

  return NextResponse.json({ valid: false }, { status: 400 })
}
