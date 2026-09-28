import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

// GET /api/cash-register?storeId=
// Returns the register state + today's movements
export async function GET(req: NextRequest) {
  try {
    const storeId = req.nextUrl.searchParams.get("storeId")
    if (!storeId) return NextResponse.json({ error: "Missing storeId" }, { status: 400 })

    const register = await prisma.cashRegister.findUnique({
      where: { storeId },
      include: {
        movements: { orderBy: { createdAt: "desc" }, take: 100 },
      },
    })

    return NextResponse.json({ data: register })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// POST /api/cash-register
// action: "open" | "close" | "cash_in" | "cash_out"
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { storeId, action, amount, notes, createdBy } = body

    if (!storeId || !action) {
      return NextResponse.json({ error: "Missing storeId or action" }, { status: 400 })
    }

    // Upsert register record
    let register = await prisma.cashRegister.findUnique({ where: { storeId } })
    if (!register) {
      register = await prisma.cashRegister.create({
        data: { storeId, currentBalance: 0, isOpen: false },
      })
    }

    if (action === "open") {
      const openingCash = amount ?? 0
      const updated = await prisma.$transaction(async (tx) => {
        const reg = await tx.cashRegister.update({
          where: { storeId },
          data: {
            isOpen: true,
            openedAt: new Date(),
            openedBy: createdBy ?? "",
            currentBalance: openingCash,
            closedAt: null,
          },
        })
        await tx.cashMovement.create({
          data: {
            storeId,
            registerId: reg.id,
            type: "open",
            amount: openingCash,
            balance: openingCash,
            notes: notes ?? "Opening cash",
            createdBy: createdBy ?? "",
          },
        })
        return reg
      })
      return NextResponse.json({ data: updated })
    }

    if (action === "close") {
      const updated = await prisma.$transaction(async (tx) => {
        const reg = await tx.cashRegister.update({
          where: { storeId },
          data: {
            isOpen: false,
            closedAt: new Date(),
            closedBy: createdBy ?? "",
          },
        })
        await tx.cashMovement.create({
          data: {
            storeId,
            registerId: reg.id,
            type: "close",
            amount: reg.currentBalance,
            balance: reg.currentBalance,
            notes: notes ?? "Closing cash",
            createdBy: createdBy ?? "",
          },
        })
        return reg
      })
      return NextResponse.json({ data: updated })
    }

    if (action === "cash_in" || action === "cash_out") {
      if (amount == null || amount <= 0) {
        return NextResponse.json({ error: "Invalid amount" }, { status: 400 })
      }
      const delta = action === "cash_in" ? amount : -amount
      const updated = await prisma.$transaction(async (tx) => {
        const reg = await tx.cashRegister.update({
          where: { storeId },
          data: { currentBalance: { increment: delta } },
        })
        await tx.cashMovement.create({
          data: {
            storeId,
            registerId: reg.id,
            type: action,
            amount,
            balance: reg.currentBalance,
            notes: notes ?? "",
            createdBy: createdBy ?? "",
          },
        })
        return reg
      })
      return NextResponse.json({ data: updated })
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
