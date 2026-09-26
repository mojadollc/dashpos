import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"
import { startOfDayPH, endOfDayPH, toPHDateString } from "@/lib/ph-time"
import { invalidateProductCache } from "@/lib/db/product-cache"

export async function GET(req: NextRequest) {
  try {
    const storeId = req.nextUrl.searchParams.get("storeId")
    if (!storeId) return NextResponse.json({ error: "Missing storeId" }, { status: 400 })
    const from = req.nextUrl.searchParams.get("from")
    const to = req.nextUrl.searchParams.get("to")
    const summary = req.nextUrl.searchParams.get("summary") === "1"
    const where: any = { storeId }
    if (from && to) {
      where.createdAt = { gte: startOfDayPH(from), lte: endOfDayPH(to) }
    } else {
      // fallback: last 7 days in PH time
      where.createdAt = { gte: startOfDayPH(toPHDateString(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000))) }
    }
    if (summary) {
      const rows = await prisma.sale.findMany({
        where,
        select: { total: true, status: true },
      })
      return NextResponse.json({ data: rows }, { headers: { "Cache-Control": "private, max-age=60" } })
    }
    const limit = (from && to) ? 5000 : 500
    const items = await prisma.sale.findMany({ where, include: { items: true }, orderBy: { createdAt: "desc" }, take: limit })
    return NextResponse.json({ data: items }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (err: any) {
    console.error("[sales GET]", err.message)
    return NextResponse.json({ error: err.message, data: [] }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { id, storeId, total, profit, paymentMethod, status, items } = body

    // Batch-fetch all products in one query instead of N individual findUnique calls
    const productIds: string[] = (items ?? []).map((i: any) => i.productId).filter(Boolean)
    const existingProducts = productIds.length
      ? await prisma.product.findMany({ where: { id: { in: productIds } }, select: { id: true, stock: true } })
      : []
    const stockMap = new Map(existingProducts.map(p => [p.id, p.stock]))

    const validItems = (items ?? []).filter((item: any) => stockMap.has(item.productId))
    const skippedItems = (items ?? []).filter((item: any) => !stockMap.has(item.productId))
    if (skippedItems.length > 0) {
      console.warn(`[sales POST] Skipped ${skippedItems.length} items with missing productIds:`, skippedItems.map((i: any) => i.productId))
    }

    if (validItems.length === 0) {
      return NextResponse.json({ error: "No valid products found in cart. Please refresh the POS and try again." }, { status: 400 })
    }

    const effectiveTotal = skippedItems.length > 0
      ? validItems.reduce((sum: number, i: any) => sum + i.subtotal, 0)
      : total
    const effectiveProfit = skippedItems.length > 0
      ? validItems.reduce((sum: number, i: any) => sum + (i.price - (i.cost ?? 0)) * i.quantity, 0)
      : (profit ?? 0)

    const sale = await prisma.$transaction(async (tx) => {
      const created = await tx.sale.create({
        data: {
          id,
          storeId,
          total: effectiveTotal,
          profit: effectiveProfit,
          paymentMethod,
          status: status ?? "completed",
          items: {
            create: validItems.map((item: any) => ({
              id: item.id,
              productId: item.productId,
              productName: item.productName,
              quantity: item.quantity,
              price: item.price,
              cost: item.cost ?? 0,
              subtotal: item.subtotal,
              selectedVariants: item.selectedVariants,
            })),
          },
        },
      })

      await Promise.all(
        validItems.map(async (item: any) => {
          const prevStock = stockMap.get(item.productId)
          if (prevStock === undefined) return
          const newStock = prevStock - item.quantity
          await tx.product.update({ where: { id: item.productId }, data: { stock: newStock } })
          await tx.inventoryTransaction.create({
            data: {
              storeId,
              productId: item.productId,
              productName: item.productName,
              type: "sale",
              quantity: -item.quantity,
              previousStock: prevStock,
              newStock,
              notes: "Sale transaction",
            },
          })
        })
      )

      return created
    })

    // Upsert daily summary — O(1) update so reports never need a full sales scan
    const isCompleted = (status ?? "completed") !== "voided"
    if (isCompleted) {
      const todayPH = toPHDateString(new Date())
      const itemsSoldCount: number = validItems.reduce((s: number, i: any) => s + i.quantity, 0)
      await prisma.$executeRaw`
        INSERT INTO daily_sales_summary (id, "storeId", date, "grossSales", "netProfit", "txCount", "itemsSold", "updatedAt")
        VALUES (gen_random_uuid()::text, ${storeId}, ${todayPH}, ${effectiveTotal}, ${effectiveProfit}, 1, ${itemsSoldCount}, now())
        ON CONFLICT ("storeId", date) DO UPDATE SET
          "grossSales" = daily_sales_summary."grossSales" + EXCLUDED."grossSales",
          "netProfit"  = daily_sales_summary."netProfit"  + EXCLUDED."netProfit",
          "txCount"    = daily_sales_summary."txCount"    + 1,
          "itemsSold"  = daily_sales_summary."itemsSold"  + EXCLUDED."itemsSold",
          "updatedAt"  = now()
      `
    }

    return NextResponse.json({ data: sale })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json()
    const { id, ...data } = body

    // Voiding a sale — restore stock and update daily summary
    if (data.status === "voided") {
      const sale = await prisma.sale.findUnique({ where: { id }, include: { items: true } })
      if (!sale || sale.status === "voided") {
        return NextResponse.json({ error: "Sale not found or already voided" }, { status: 400 })
      }

      await prisma.$transaction(async (tx) => {
        // Mark sale as voided
        await tx.sale.update({ where: { id }, data: { status: "voided", voidedAt: new Date() } })

        // Restore stock for each item
        for (const item of sale.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { increment: item.quantity } },
          }).catch(() => {}) // product may have been deleted

          await tx.inventoryTransaction.create({
            data: {
              storeId: sale.storeId,
              productId: item.productId,
              productName: item.productName,
              type: "void",
              quantity: item.quantity,
              previousStock: 0,
              newStock: 0,
              notes: `Void of sale ${id}`,
            },
          }).catch(() => {})
        }

        // Subtract from daily summary
        const todayPH = toPHDateString(sale.createdAt)
        const itemsSoldCount = sale.items.reduce((s, i) => s + i.quantity, 0)
        await tx.$executeRaw`
          UPDATE daily_sales_summary SET
            "grossSales" = GREATEST(0, "grossSales" - ${sale.total}),
            "netProfit"  = "netProfit" - ${sale.profit},
            "txCount"    = GREATEST(0, "txCount" - 1),
            "itemsSold"  = GREATEST(0, "itemsSold" - ${itemsSoldCount}),
            "updatedAt"  = now()
          WHERE "storeId" = ${sale.storeId} AND date = ${todayPH}
        `
      })

      // Invalidate product cache so POS gets fresh stock
      invalidateProductCache(sale.storeId)

      const updated = await prisma.sale.findUnique({ where: { id }, include: { items: true } })
      return NextResponse.json({ data: updated })
    }

    const sale = await prisma.sale.update({ where: { id }, data })
    return NextResponse.json({ data: sale })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
