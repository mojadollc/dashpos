import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

// GET /api/store-users?externalId=xxx
// Also supports ?mainExternalId=xxx to list all users across all branches under HQ
export async function GET(req: NextRequest) {
  const externalId     = req.nextUrl.searchParams.get("externalId")
  const mainExternalId = req.nextUrl.searchParams.get("mainExternalId")

  if (!externalId && !mainExternalId) {
    return NextResponse.json({ error: "Missing externalId or mainExternalId" }, { status: 400 })
  }

  const where = mainExternalId
    ? { mainExternalId }
    : { externalId: externalId! }

  const items = await prisma.storeUser.findMany({ where, orderBy: { createdAt: "asc" } })
  return NextResponse.json({ data: items })
}

export async function POST(req: NextRequest) {
  try {
    const { externalId, mainExternalId, name, username, pin, role, isActive, allowedFeatures, permissions } = await req.json()
    if (!externalId) return NextResponse.json({ error: "Missing externalId" }, { status: 400 })

    // mainExternalId defaults to externalId for single-store setups
    const resolvedMainId = mainExternalId || externalId

    // Check uniqueness within the HQ group (mainExternalId + username)
    const existing = await prisma.storeUser.findFirst({
      where: { mainExternalId: resolvedMainId, username: username.toLowerCase().trim() },
    })
    if (existing) {
      return NextResponse.json({ error: "Username already exists in this store group." }, { status: 400 })
    }

    const item = await prisma.storeUser.create({
      data: {
        externalId,
        mainExternalId: resolvedMainId,
        name,
        username: username.toLowerCase().trim(),
        pin,
        role,
        isActive: isActive ?? true,
        allowedFeatures,
        permissions,
      },
    })
    return NextResponse.json({ data: item })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { id, name, username, pin, role, isActive, allowedFeatures, permissions, externalId, mainExternalId } = await req.json()
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })

    const data: Record<string, any> = {}
    if (name !== undefined)            data.name = name
    if (username !== undefined)        data.username = username.toLowerCase().trim()
    if (pin !== undefined)             data.pin = String(pin).trim()
    if (role !== undefined)            data.role = role
    if (isActive !== undefined)        data.isActive = isActive
    if (allowedFeatures !== undefined) data.allowedFeatures = allowedFeatures
    if (permissions !== undefined)     data.permissions = permissions
    if (externalId !== undefined)      data.externalId = externalId       // reassign to branch
    if (mainExternalId !== undefined)  data.mainExternalId = mainExternalId

    const item = await prisma.storeUser.update({ where: { id }, data })

    // If PIN changed, sync the new PIN to ALL owner rows across all branches
    // so the owner can login with any store ID using the same PIN
    if (pin !== undefined && item.role === "owner" && item.mainExternalId) {
      await prisma.storeUser.updateMany({
        where: { mainExternalId: item.mainExternalId, role: "owner", id: { not: id } },
        data: { pin: String(pin).trim(), updatedAt: new Date() },
      }).catch(() => {})
    }

    // Invalidate all sessions for this user so they must re-login
    if (pin !== undefined) {
      await prisma.userSession.deleteMany({ where: { userId: id } }).catch(() => {})
    }

    return NextResponse.json({ data: item })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })
  await prisma.storeUser.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
