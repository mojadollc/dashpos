import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

export async function POST(req: NextRequest) {
  try {
    const { token } = await req.json()
    if (!token) return NextResponse.json({ ok: true })
    // Delete the session row so the token is immediately invalid
    await prisma.userSession.deleteMany({ where: { token } })
    return NextResponse.json({ ok: true })
  } catch {
    // Best-effort — client has already cleared localStorage
    return NextResponse.json({ ok: true })
  }
}
