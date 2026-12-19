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

      // Second: cross-branch match via mainExternalId
      if (!user) {
        user = await prisma.storeUser.findFirst({
          where: { username: cleanUsername, pin: cleanPin, isActive: true },
        })
      }

      if (!user) return NextResponse.json({ error: "Invalid username or PIN." }, { status: 401 })

      const mainStoreId = user.mainExternalId || user.externalId

      // Fetch all active branches under this HQ so the client can show a picker
      const allBranches = await prisma.storeBranch.findMany({
        where: { mainExternalId: mainStoreId, isActive: true },
        orderBy: { branchName: "asc" },
        select: { id: true, branchExternalId: true, branchName: true, address: true },
      })

      // Build branch list: include the main store + all branches
      // so the cashier can also choose to log into HQ
      const mainSub = await prisma.customerSubscription.findFirst({
        where: { externalId: mainStoreId },
        select: { storeName: true },
      })

      const branchList = [
        // Main store as first option
        {
          id: "main",
          branchExternalId: mainStoreId,
          branchName: mainSub?.storeName || "Main Store",
          address: "",
        },
        ...allBranches,
      ]

      // If only 1 option (no branches) — skip picker, login directly
      const activeStoreId = storeId?.trim() || user.externalId
      const token = await createSession(user.id, deviceInfo, ip)

      if (allBranches.length === 0) {
        // Single store — record shift and return
        prisma.cashierShift.create({
          data: { userId: user.id, userName: user.name, storeId: activeStoreId, mainStoreId, deviceInfo: deviceInfo ?? null, ipAddress: ip ?? null },
        }).catch(() => {})

        return NextResponse.json({
          token,
          user: { ...user, updatedAt: user.updatedAt.toISOString() },
          activeStoreId,
          mainStoreId,
          branches: null, // no picker needed
        })
      }

      // Multi-branch — return branches list, client will show picker
      // Shift is recorded AFTER branch is selected (via /api/cashier-shifts POST)
      return NextResponse.json({
        token,
        user: { ...user, updatedAt: user.updatedAt.toISOString() },
        activeStoreId,
        mainStoreId,
        branches: branchList,
      })
    }

    // ── Legacy: storeId + PIN (no username) ───────────────────────────────────
    if (!storeId || !pin) return NextResponse.json({ error: "Missing fields" }, { status: 400 })

    const user = await prisma.storeUser.findFirst({
      where: { externalId: storeId.trim(), pin: pin.trim(), isActive: true },
    })
    if (!user) return NextResponse.json({ error: "Invalid Store ID or PIN." }, { status: 401 })

    const token = await createSession(user.id, deviceInfo, ip)
    const mainStoreId = user.mainExternalId || user.externalId

    prisma.cashierShift.create({
      data: { userId: user.id, userName: user.name, storeId: storeId.trim(), mainStoreId, deviceInfo: deviceInfo ?? null, ipAddress: ip ?? null },
    }).catch(() => {})

    return NextResponse.json({ token, user: { ...user, updatedAt: user.updatedAt.toISOString() }, activeStoreId: storeId.trim(), mainStoreId })
  } catch (err) {
    console.error("staff login error:", err)
    return NextResponse.json({ error: "Login failed. Please try again." }, { status: 500 })
  }
}
