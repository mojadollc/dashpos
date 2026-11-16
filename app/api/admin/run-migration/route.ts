import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

const ADMIN_PIN = process.env.NEXT_PUBLIC_ADMIN_PIN || "superadmin2024"

export async function POST(req: NextRequest) {
  const { adminPin } = await req.json()
  if (adminPin !== ADMIN_PIN) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    await prisma.$executeRawUnsafe(`ALTER TABLE "user_sessions" ADD COLUMN IF NOT EXISTS "deviceInfo" TEXT`)
    await prisma.$executeRawUnsafe(`ALTER TABLE "user_sessions" ADD COLUMN IF NOT EXISTS "ipAddress" TEXT`)
    await prisma.$executeRawUnsafe(`ALTER TABLE "user_sessions" ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP`)
    return NextResponse.json({ success: true, message: "user_sessions columns added" })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
