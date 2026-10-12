import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"
import { todayStartPH, todayEndPH } from "@/lib/ph-time"

function isTobacco(category: string) {
  const c = category.trim().toLowerCase()
  return c === "tobacco" || c === "cigarette" || c === "cigarettes" || c.includes("tobacco") || c.includes("cigarette")
}

export async function GET(req: NextRequest) {
  try {
    const storeId = req.nextUrl.searchParams.get("storeId")
    if (!storeId) return NextResponse.json({ error: "Missing storeId" }, { status: 400 })

    const from = req.nextUrl.searchParams.get("from")
    const to = req.nextUrl.searchParams.get("to")

    // 1. Get all tobacco products for this store
    const tobaccoProducts = await prisma.product.findMany({
      where: { storeId },
      select: { id: true, name: true, category: true, stock: true, cost: true },
    }).then(rows => rows.filter(p => isTobacco(p.category)))

    const tobaccoIds = tobaccoProducts.map(p => p.id)

    if (tobaccoIds.length === 0) {
      return NextResponse.json({
        data: {
          grossIncome: [],
          netIncome: [],
          quantitiesSold: [],
          costCapital: [],
          totals: { gross: 0, net: 0, qtySold: 0, stockValue: 0 },
          today: { gross: 0, net: 0, qtySold: 0 },
        },
      })
    }

    // Build date filter — parse YYYY-MM-DD or ISO, clamp to full PH day (UTC+8)
    const dateFilter: Record<string, any> = {}
    if (from && to) {
      // Strip to date part only (handles both YYYY-MM-DD and ISO strings)
      const fromDateStr = from.substring(0, 10)
      const toDateStr   = to.substring(0, 10)
      // PH is UTC+8 — start of day PH = previous day 16:00 UTC, end of day PH = that day 15:59:59 UTC
      const fromUTC = new Date(`${fromDateStr}T00:00:00+08:00`)
      const toUTC   = new Date(`${toDateStr}T23:59:59.999+08:00`)
      dateFilter.createdAt = { gte: fromUTC, lte: toUTC }
    }

    // 2. Get sale items for tobacco products within date range — include sale.createdAt for daily grouping
    const saleItems = await prisma.saleItem.findMany({
      where: {
        productId: { in: tobaccoIds },
        sale: { storeId, status: { not: "voided" }, ...dateFilter },
      },
      select: {
        productId: true,
        quantity: true,
        price: true,
        cost: true,
        subtotal: true,
        sale: { select: { createdAt: true } },
      },
    })

    // 3. Aggregate per product
    const productMap = new Map<string, {
      productId: string
      productName: string
      category: string
      qtySold: number
      grossIncome: number
      netIncome: number
      currentStock: number
      cost: number
    }>()

    for (const p of tobaccoProducts) {
      productMap.set(p.id, {
        productId: p.id,
        productName: p.name,
        category: p.category,
        qtySold: 0,
        grossIncome: 0,
        netIncome: 0,
        currentStock: p.stock,
        cost: p.cost,
      })
    }

    for (const item of saleItems) {
      if (!item.productId) continue  // null-safe guard
      const entry = productMap.get(item.productId)
      if (!entry) continue
      entry.qtySold += item.quantity
      entry.grossIncome += item.subtotal
      entry.netIncome += (item.price - item.cost) * item.quantity
    }

    // 4. Build daily breakdown grouped by PH date
    const dailyMap = new Map<string, { date: string; gross: number; net: number; qtySold: number }>()
    for (const item of saleItems) {
      if (!item.productId || !item.sale?.createdAt) continue
      // Group by PH date (UTC+8)
      const phDate = new Date(item.sale.createdAt).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })
      const ex = dailyMap.get(phDate) ?? { date: phDate, gross: 0, net: 0, qtySold: 0 }
      ex.gross   += item.subtotal
      ex.net     += (item.price - item.cost) * item.quantity
      ex.qtySold += item.quantity
      dailyMap.set(phDate, ex)
    }
    const daily = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date))

    const rows = Array.from(productMap.values()).sort((a, b) => b.grossIncome - a.grossIncome)

    const totals = rows.reduce(
      (acc, r) => ({
        gross: acc.gross + r.grossIncome,
        net: acc.net + r.netIncome,
        qtySold: acc.qtySold + r.qtySold,
        stockValue: acc.stockValue + r.currentStock * r.cost,
      }),
      { gross: 0, net: 0, qtySold: 0, stockValue: 0 }
    )

    // Today's stats — always PH timezone today
    const todayStart = todayStartPH()
    const todayEnd = todayEndPH()
    const todayItems = await prisma.saleItem.findMany({
      where: {
        productId: { in: tobaccoIds },
        sale: { storeId, status: { not: "voided" }, createdAt: { gte: todayStart, lte: todayEnd } },
      },
      select: { productId: true, quantity: true, price: true, cost: true, subtotal: true },
    })

    const todayTotals = todayItems.reduce(
      (acc, i) => ({
        gross: acc.gross + i.subtotal,
        net: acc.net + (i.price - i.cost) * i.quantity,
        qtySold: acc.qtySold + i.quantity,
      }),
      { gross: 0, net: 0, qtySold: 0 }
    )

    return NextResponse.json({
      data: {
        grossIncome:     rows.map(r => ({ productId: r.productId, productName: r.productName, category: r.category, value: r.grossIncome })),
        netIncome:       rows.map(r => ({ productId: r.productId, productName: r.productName, category: r.category, value: r.netIncome })),
        quantitiesSold:  rows.map(r => ({ productId: r.productId, productName: r.productName, category: r.category, value: r.qtySold })),
        costCapital:     rows.map(r => ({ productId: r.productId, productName: r.productName, category: r.category, stock: r.currentStock, cost: r.cost, value: r.currentStock * r.cost })),
        daily,
        totals,
        today: todayTotals,
      },
    })
  } catch (err: any) {
    console.error("[tobacco GET]", err)
    return NextResponse.json({ error: err.message ?? "Internal server error" }, { status: 500 })
  }
}
