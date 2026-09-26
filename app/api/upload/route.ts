import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "crypto"
import { uploadToR2 } from "@/lib/storage/r2"

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData()
    const file = form.get("file") as File | null
    let productId = (form.get("productId") as string | null)?.trim()

    if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 })
    if (!file.size) return NextResponse.json({ error: "Empty file" }, { status: 400 })

    if (!productId || productId === "undefined" || productId === "null") {
      productId = `prod_${randomUUID()}`
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    if (!buffer.length) return NextResponse.json({ error: "Empty buffer" }, { status: 400 })

    const safeId = productId.replace(/[^a-zA-Z0-9_-]/g, "_")
    const key = `${safeId}_${Date.now()}.jpg`

    const url = await uploadToR2(key, buffer, file.type || "image/jpeg")

    console.log(`[upload] ${buffer.length} bytes → R2 key=${key}`)

    return NextResponse.json({ url, productId: safeId })
  } catch (err: any) {
    console.error("[upload] error:", err.message)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
