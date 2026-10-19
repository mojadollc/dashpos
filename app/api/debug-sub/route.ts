import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

export async function POST(req: NextRequest) {
  const { id, secret } = await req.json()
  if (secret !== "payroo-fix-2024") return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const updated = await prisma.customerSubscription.update({
    where: { id },
    data: {
      status: "active",
      xenditPaymentStatus: "PAID",
      startDate: new Date(),
      endDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)),
      notes: "manually restored - was corrupted pending",
    },
  })

  return NextResponse.json({ ok: true, updated })
}
