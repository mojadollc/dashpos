import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"
import { createSession } from "@/lib/session"

export async function POST(req: NextRequest) {
  try {
    const { storeId, pin, username, deviceInfo } = await req.json()
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? undefined

    // Username + PIN login (cashier/subadmin self-login)
    if (username && pin) {
      const user = await prisma.storeUser.findFirst({
        where: { username: username.toLowerCase().trim(), pin: pin.trim(), isActive: true },
      })
      if (!user) return NextResponse.json({ error: "Invalid username or PIN." }, { status: 401 })
      const token = await createSession(user.id, deviceInfo, ip)
      return NextResponse.json({ token, user: { ...user, updatedAt: user.updatedAt.toISOString() } })
    }

    // Legacy: storeId + PIN
    if (!storeId || !pin) return NextResponse.json({ error: "Missing fields" }, { status: 400 })
    const user = await prisma.storeUser.findFirst({
      where: { externalId: storeId.trim(), pin: pin.trim(), isActive: true },
    })
    if (!user) return NextResponse.json({ error: "Invalid Store ID or PIN." }, { status: 401 })
    const token = await createSession(user.id, deviceInfo, ip)
    return NextResponse.json({ token, user: { ...user, updatedAt: user.updatedAt.toISOString() } })
  } catch (err) {
    console.error("staff login error:", err)
    return NextResponse.json({ error: "Login failed. Please try again." }, { status: 500 })
  }
}
