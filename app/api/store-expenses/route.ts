import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"
import { toPHDateString } from "@/lib/ph-time"

// GET /api/store-expenses?storeId=&from=YYYY-MM-DD&to=YYYY-MM-DD
export async function GET(req: NextRequest) {
  try {
    const storeId = req.nextUrl.searchParams.get("storeId")
    if (!storeId) return NextResponse.json({ error: "Missing storeId" }, { status: 400 })

    const from = req.nextUrl.searchParams.get("from")
    const to = req.nextUrl.searchParams.get("to")
    const category = req.nextUrl.searchParams.get("category")

    const expenses = await prisma.storeExpense.findMany({
      where: {
        storeId,
        ...(from && to ? { date: { gte: from, lte: to } } : {}),
        ...(category ? { category: category as any } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    })

    return NextResponse.json({ data: expenses })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// POST /api/store-expenses
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { storeId, title, amount, category, notes, receiptUrl, createdBy } = body

    if (!storeId || !title || amount == null) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    const expense = await prisma.storeExpense.create({
      data: {
        storeId,
        title,
        amount,
        category: category ?? "miscellaneous",
        notes: notes ?? "",
        receiptUrl: receiptUrl ?? "",
        createdBy: createdBy ?? "",
        date: toPHDateString(new Date()),
      },
    })

    return NextResponse.json({ data: expense })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// PATCH /api/store-expenses  { id, ...fields }
export async function PATCH(req: NextRequest) {
  try {
    const { id, ...data } = await req.json()
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })

    const expense = await prisma.storeExpense.update({ where: { id }, data })
    return NextResponse.json({ data: expense })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// DELETE /api/store-expenses?id=
export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id")
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })

    await prisma.storeExpense.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
