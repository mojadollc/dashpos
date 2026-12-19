import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"
import { createSession } from "@/lib/session"

export async function POST(req: NextRequest) {
  try {
    const { storeId, pin, username, deviceInfo } = await req.json()
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? undefined

    // ── Username + PIN login (cashier/subadmin self-login) ────────────────────
    if (username && pin) {
      const cleanUsername = username.toLowerCase().trim()
      const cleanPin = pin.trim()

      // First: try exact match on externalId (branch-specific login)
      let user = storeId
        ? await prisma.storeUser.findFirst({
            where: { externalId: storeId.trim(), username: cleanUsername, pin: cleanPin, isActive: true },
          })
        : null

      // Second: try cross-branch match via mainExternalId
      // This allows a cashier registered under HQ to log in at any branch
      if (!user) {
        user = await prisma.storeUser.findFirst({
          where: { username: cleanUsername, pin: cleanPin, isActive: true },
        })
      }

      if (!user) return NextResponse.json({ error: "Invalid username or PIN." }, { status: 401 })

      // Resolve which store/branch this login is for
      // If storeId was provided and differs from user.externalId, the cashier is
      // logging into a branch — record the active branch in the response
      const activeStoreId = storeId?.trim() || user.externalId
      const mainStoreId   = user.mainExternalId || user.externalId

      const token = await createSession(user.id, deviceInfo, ip)

      // Record shift login (fire-and-forget — don't fail login if this errors)
      prisma.cashierShift.create({
        data: {
          userId:     user.id,
          userName:   user.name,
          storeId:    activeStoreId,
          mainStoreId,
          deviceInfo: deviceInfo ?? null,
          ipAddress:  ip ?? null,
        },
      }).catch(err => console.error("[cashier-shift] login record failed:", err))

      return NextResponse.json({
        token,
        user: { ...user, updatedAt: user.updatedAt.toISOString() },
        activeStoreId,
        mainStoreId,
      })
    }

    // ── Legacy: storeId + PIN (no username) ───────────────────────────────────
    if (!storeId || !pin) return NextResponse.json({ error: "Missing fields" }, { status: 400 })

    const user = await prisma.storeUser.findFirst({
      where: { externalId: storeId.trim(), pin: pin.trim(), isActive: true },
    })
    if (!user) return NextResponse.json({ error: "Invalid Store ID or PIN." }, { status: 401 })

    const token = await createSession(user.id, deviceInfo, ip)

    prisma.cashierShift.create({
      data: {
        userId:     user.id,
        userName:   user.name,
        storeId:    storeId.trim(),
        mainStoreId: user.mainExternalId || user.externalId,
        deviceInfo: deviceInfo ?? null,
        ipAddress:  ip ?? null,
      },
    }).catch(err => console.error("[cashier-shift] login record failed:", err))

    return NextResponse.json({ token, user: { ...user, updatedAt: user.updatedAt.toISOString() } })
  } catch (err) {
    console.error("staff login error:", err)
    return NextResponse.json({ error: "Login failed. Please try again." }, { status: 500 })
  }
}
