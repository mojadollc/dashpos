import { NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"

const ADMIN_ID = "__admin__"

async function getLogoUrl(): Promise<string | null> {
  try {
    const row = await (prisma as any).adminConfig.findUnique({ where: { id: ADMIN_ID } })
    const url = row?.config?.app_logo_url || process.env.APP_LOGO_URL
    return url || null
  } catch {
    return process.env.APP_LOGO_URL || null
  }
}

export async function GET() {
  const logoUrl = await getLogoUrl()

  if (!logoUrl) {
    return NextResponse.redirect(new URL("/admin-logo.webp", "https://placeholder"), {
      status: 302,
      headers: { Location: "/admin-logo.webp" },
    })
  }

  try {
    const res = await fetch(logoUrl, { next: { revalidate: 0 } })
    if (!res.ok) throw new Error("fetch failed")

    const contentType = res.headers.get("content-type") || "image/png"
    const buffer = await res.arrayBuffer()

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      },
    })
  } catch {
    return NextResponse.redirect("/admin-logo.webp", { status: 302 })
  }
}
