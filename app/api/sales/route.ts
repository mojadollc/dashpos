import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"
import { startOfDayPH, endOfDayPH, toPHDateString } from "@/lib/ph-time"
import { invalidateProductCache } from "@/lib/db/product-cache"
import { audit } from "@/lib/audit"
import { Prisma } from "@prisma/client"

const ALLOWED_PAYMENT_METHODS = ["cash", "card", "gcash", "maya", "utang", "other"] as const
const ALLOWED_STATUSES = ["completed", "pending", "cancelled", "voided"] as const

function safeLog(level: "error" | "warn", tag: string, message: unknown) {
  const sanitized = String(message).replace(/[\r\n]/g, " ")
  console[level](tag, sanitized)
}

export async function GET(req: NextRequest) {
  try {
    const storeId = req.nextUrl.searchParams.get("storeId")
    if (!storeId) return NextResponse.json({ error: "Missing storeId" }, { status: 400 })
    const from = req.nextUrl.searchParams.get("from")
    const to = req.nextUrl.searchParams.get("to")
    const summary = req.nextUrl.searchParams.get("summary") === "1"
    const where: Prisma.SaleWhereInput = { storeId }
    if (from && to) {
      where.createdAt = { gte: startOfDayPH(from), lte: endOfDayPH(to) }
    } else {
      where.createdAt = { gte: startOfDayPH(toPHDateString(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000))) }
    }
    if (summary) {
      const rows = await prisma.sale.findMany({ where, select: { total: true, status: true } })
      return NextResponse.json({ data: rows }, { headers: { "Cache-Control": "private, max-age=60" } })
    }
    const limit = (from && to) ? 5000 : 500
    const items = await prisma.sale.findMany({ where, include: { items: true }, orderBy: { createdAt: "desc" }, take: limit })
    return NextResponse.json({ data: items }, { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } })
  } catch (err: any) {
    safeLog("error", "[sales GET]", err.message)
    return NextResponse.json({ error: "Internal server error", data: [] }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { id, storeId, total, profit, paymentMethod, status, items } = body
    const idempotencyKey = req.headers.get("Idempotency-Key") || id

    if (!storeId) return NextResponse.json({ error: "Missing storeId" }, { status: 400 })
    if (!items?.length) return NextResponse.json({ error: "Cart is empty" }, { status: 400 })
    if (typeof total !== "number" || !isFinite(total) || total < 0)
      return NextResponse.json({ error: "Invalid total" }, { status: 400 })
    if (profit !== undefined && (typeof profit !== "number" || !isFinite(profit)))
      return NextResponse.json({ error: "Invalid profit" }, { status: 400 })
    if (paymentMethod && !(ALLOWED_PAYMENT_METHODS as readonly string[]).includes(paymentMethod))
      return NextResponse.json({ error: "Invalid paymentMethod" }, { status: 400 })
    if (status && !(ALLOWED_STATUSES as readonly string[]).includes(status))
      return NextResponse.json({ error: "Invalid status" }, { status: 400 })

    // Idempotency: if this sale was already processed, return the existing record
    if (idempotencyKey) {
      const existing = await prisma.sale.findUnique({ where: { id: idempotencyKey }, include: { items: true } })
      if (existing) return NextResponse.json({ data: existing, idempotent: true })
    }

    // Batch-fetch known products for stock deduction — unknown productIds are allowed (nullable FK)
    const productIds: string[] = items.map((i: any) => i.productId).filter(Boolean)
    const existingProducts = productIds.length
      ? await prisma.product.findMany({ where: { id: { in: productIds } }, select: { id: true, stock: true } })
      : []
    const stockMap = new Map(existingProducts.map(p => [p.id, p.stock]))

    // ALL items are saved — no items are rejected
    // Items with unknown productId get productId set to null (product was deleted/changed)
    const saleItems = items.map((item: any) => ({
      id: item.id,
      productId: stockMap.has(item.productId) ? item.productId : null,
      productName: item.productName,
      quantity: item.quantity,
      price: item.price,
      cost: item.cost ?? 0,
      subtotal: item.subtotal,
      selectedVariants: item.selectedVariants,
    }))

    const unknownCount = saleItems.filter((i: any) => !i.productId).length
    if (unknownCount > 0) {
      safeLog("warn", "[sales POST]", `${unknownCount} items have unknown productId — saved without stock deduction`)
    }

    const sale = await prisma.$transaction(async (tx) => {
      const created = await tx.sale.create({
        data: {
          id: idempotencyKey,
          storeId,
          total,
          profit: profit ?? 0,
          paymentMethod,
          status: status ?? "completed",
          items: { create: saleItems },
        },
        include: { items: true },
      })

      // Only deduct stock for items with a known productId
      await Promise.all(
        saleItems
          .filter((item: any) => item.productId && stockMap.has(item.productId))
          .map(async (item: any) => {
            const prevStock = stockMap.get(item.productId)!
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

    // Upsert daily summary — skip non-revenue statuses
    const finalStatus = status ?? "completed"
    if (finalStatus === "completed") {
      const todayPH = toPHDateString(new Date())
      const itemsSoldCount: number = items.reduce((s: number, i: any) => s + i.quantity, 0)
      await prisma.$executeRaw`
        INSERT INTO daily_sales_summary (id, "storeId", date, "grossSales", "netProfit", "txCount", "itemsSold", "updatedAt")
        VALUES (gen_random_uuid()::text, ${storeId}, ${todayPH}, ${total}, ${profit ?? 0}, 1, ${itemsSoldCount}, now())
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
    safeLog("error", "[sales POST]", err.message)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json()
    const { id, ...data } = body

    if (data.status === "voided") {
      if (!data.userId) return NextResponse.json({ error: "Missing userId for void" }, { status: 400 })

      const sale = await prisma.sale.findUnique({ where: { id }, include: { items: true } })
      if (!sale || sale.status === "voided") {
        return NextResponse.json({ error: "Sale not found or already voided" }, { status: 400 })
      }

      await prisma.$transaction(async (tx) => {
        await tx.sale.update({ where: { id }, data: { status: "voided", voidedAt: new Date() } })

        for (const item of sale.items) {
          if (!item.productId) continue // product was deleted, nothing to restore

          const product = await tx.product.findUnique({ where: { id: item.productId }, select: { stock: true } })
          const prevStock = product?.stock ?? 0
          const newStock = prevStock + item.quantity

          await tx.product.update({
            where: { id: item.productId },
            data: { stock: newStock },
          })

          await tx.inventoryTransaction.create({
            data: {
              storeId: sale.storeId,
              productId: item.productId,
              productName: item.productName,
              type: "void",
              quantity: item.quantity,
              previousStock: prevStock,
              newStock,
              notes: `Void of sale ${id}`,
            },
          })
        }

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

      invalidateProductCache(sale.storeId)

      // Audit log — record who voided and what the sale was worth
      await audit({
        storeId:  sale.storeId,
        userId:   data.userId,
        userName: data.userName ?? "",
        action:   "void_sale",
        entity:   "sale",
        entityId: id,
        meta:     { total: sale.total, profit: sale.profit, itemCount: sale.items.length },
      })

      const updated = await prisma.sale.findUnique({ where: { id }, include: { items: true } })
      return NextResponse.json({ data: updated })
    }

    const sale = await prisma.sale.update({ where: { id }, data })
    return NextResponse.json({ data: sale })
  } catch (err: any) {
    safeLog("error", "[sales PATCH]", err.message)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
