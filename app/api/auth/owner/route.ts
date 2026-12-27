import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"
import { createSession } from "@/lib/session"

export async function POST(req: NextRequest) {
  try {
    const { email, pin, deviceInfo } = await req.json()
    if (!email || !pin) return NextResponse.json({ error: "Missing fields" }, { status: 400 })
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? undefined

    const identifier = email.toLowerCase().trim()
    const isStoreId = /^\d+$/.test(identifier)

    // If logging in with store ID, check storeUser directly first
    if (isStoreId) {
      // Try exact match first (owner row has externalId = identifier)
      let owner = await prisma.storeUser.findFirst({
        where: { externalId: identifier, role: "owner", pin: pin.trim(), isActive: true },
      })
      // Fallback: branch store — owner row lives under HQ externalId
      // Also handles case where owner row has wrong/blank externalId but correct mainExternalId
      if (!owner) {
        const branch = await prisma.storeBranch.findFirst({
          where: { branchExternalId: identifier },
          select: { mainExternalId: true },
        })
        if (branch?.mainExternalId) {
          // Try by mainExternalId first (newer rows)
          owner = await prisma.storeUser.findFirst({
            where: { mainExternalId: branch.mainExternalId, role: "owner", pin: pin.trim(), isActive: true },
          })
          // Also try by externalId = HQ id (older rows where mainExternalId may be blank)
          if (!owner) {
            owner = await prisma.storeUser.findFirst({
              where: { externalId: branch.mainExternalId, role: "owner", pin: pin.trim(), isActive: true },
            })
          }
        }
      }
      if (owner) {
        const sub = await prisma.customerSubscription.findFirst({
          where: { externalId: identifier },
          orderBy: { createdAt: "desc" },
        })
        const mainStoreId = owner.mainExternalId || owner.externalId
        const token = await createSession(owner.id, deviceInfo, ip)
        prisma.cashierShift.create({
          data: { userId: owner.id, userName: owner.name, storeId: identifier, mainStoreId, deviceInfo: deviceInfo ?? null, ipAddress: ip ?? null },
        }).catch(() => {})
        // Return owner with externalId = the store they logged into (not HQ)
        const userOut = { ...owner, externalId: identifier, mainExternalId: mainStoreId, updatedAt: owner.updatedAt.toISOString() }
        return NextResponse.json({ token, user: userOut, subscription: sub ? { ...sub, endDate: sub.endDate?.toISOString() ?? null, startDate: sub.startDate?.toISOString() ?? null, createdAt: sub.createdAt?.toISOString() ?? null, updatedAt: sub.updatedAt?.toISOString() ?? null } : null })
      }
    }

    const where = isStoreId ? { externalId: identifier } : { ownerEmail: identifier }

    let sub = await prisma.customerSubscription.findFirst({
      where: { ...where, status: "active" },
      orderBy: { createdAt: "desc" },
    })
    if (!sub) {
      sub = await prisma.customerSubscription.findFirst({ where, orderBy: { createdAt: "desc" } })
    }
    if (!sub) return NextResponse.json({ error: "Store ID or email not found. Please check and try again." }, { status: 404 })

    if (sub.status === "pending") {
      const hasOwner = await prisma.storeUser.findFirst({
        where: { externalId: sub.externalId, role: "owner", isActive: true },
      })
      if (!hasOwner) return NextResponse.json({ error: "Your payment is still being processed. Please wait a few minutes and try again." }, { status: 403 })
      const activeSub = await prisma.customerSubscription.findFirst({
        where: { externalId: sub.externalId, status: "active" },
      })
      if (!activeSub) return NextResponse.json({ error: "Your payment is still being processed. Please wait a few minutes and try again." }, { status: 403 })
      sub = activeSub
    }

    const owner = await prisma.storeUser.findFirst({
      where: { externalId: sub.externalId, role: "owner", pin: pin.trim(), isActive: true },
    })
    if (!owner) return NextResponse.json({ error: "Incorrect PIN. Please try again." }, { status: 401 })

    const token = await createSession(owner.id, deviceInfo, ip)
    prisma.cashierShift.create({
      data: { userId: owner.id, userName: owner.name, storeId: sub.externalId, mainStoreId: owner.mainExternalId || sub.externalId, deviceInfo: deviceInfo ?? null, ipAddress: ip ?? null },
    }).catch(() => {})
    return NextResponse.json({ token, user: { ...owner, updatedAt: owner.updatedAt.toISOString() }, subscription: { ...sub, endDate: sub.endDate?.toISOString() ?? null, startDate: sub.startDate?.toISOString() ?? null, createdAt: sub.createdAt?.toISOString() ?? null, updatedAt: sub.updatedAt?.toISOString() ?? null } })
  } catch (err) {
    console.error("owner login error:", err)
    return NextResponse.json({ error: "Login failed. Please try again." }, { status: 500 })
  }
}
