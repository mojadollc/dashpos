import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")
  const id    = req.nextUrl.searchParams.get("id")

  // Token-based verify (used by use-auth.tsx session polling)
  if (token) {
    const session = await prisma.userSession.findUnique({
      where: { token },
      include: { user: { select: { isActive: true } } },
    })
    if (!session || session.expiresAt < new Date() || !session.user.isActive) {
      return NextResponse.json({ valid: false }, { headers: { "Cache-Control": "no-store" } })
    }
    return NextResponse.json({ valid: true }, { headers: { "Cache-Control": "no-store" } })
  }

  // Legacy id-based verify (used by older clients)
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
