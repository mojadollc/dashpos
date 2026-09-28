import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

export async function GET(req: NextRequest) {
  try {
    const storeId = req.nextUrl.searchParams.get("storeId")
    if (!storeId) return NextResponse.json({ error: "Missing storeId" }, { status: 400 })

    const [products, sales, summary] = await Promise.all([
      prisma.product.findMany({
        where: { storeId },
        orderBy: { name: "asc" },
        select: {
          id: true, name: true, barcode: true, price: true, cost: true,
          stock: true, category: true, unit: true, sku: true,
          onSale: true, salePrice: true, createdAt: true, updatedAt: true,
        },
      }),
      prisma.sale.findMany({
        where: { storeId },
        orderBy: { createdAt: "desc" },
        take: 10000,
        include: { items: true },
      }),
      (prisma as any).dailySalesSummary.findMany({
        where: { storeId },
        orderBy: { date: "asc" },
      }),
    ])

    const archive = {
      version: 1,
      storeId,
      exportedAt: new Date().toISOString(),
      inventory: { count: products.length, data: products },
      sales: { count: sales.length, data: sales },
      dailySummary: { count: summary.length, data: summary },
    }

    return NextResponse.json(archive, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (err: any) {
    console.error("[backup GET]", err.message)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
