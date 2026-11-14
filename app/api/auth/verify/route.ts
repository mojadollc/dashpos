import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")
  if (!token) return NextResponse.json({ valid: false }, { status: 400 })

  const session = await prisma.userSession.findUnique({
    where: { token },
    include: { user: { select: { isActive: true } } },
  })

  if (!session || session.expiresAt < new Date() || !session.user.isActive) {
    return NextResponse.json({ valid: false }, { headers: { "Cache-Control": "no-store" } })
  }

  return NextResponse.json({ valid: true }, { headers: { "Cache-Control": "no-store" } })
}
