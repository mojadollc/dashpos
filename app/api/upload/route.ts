import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "crypto"
import sharp from "sharp"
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

    const raw = Buffer.from(await file.arrayBuffer())
    if (!raw.length) return NextResponse.json({ error: "Empty buffer" }, { status: 400 })

    // Convert to WebP — quality 82 is a good balance of size vs quality
    const webp = await sharp(raw)
      .rotate()                    // auto-rotate based on EXIF orientation
      .resize(1200, 1200, {        // max 1200×1200, never upscale
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer()

    const safeId = productId.replace(/[^a-zA-Z0-9_-]/g, "_")
    const key = `${safeId}_${Date.now()}.webp`

    const url = await uploadToR2(key, webp, "image/webp")

    const savedKB = Math.round(raw.length / 1024)
    const webpKB = Math.round(webp.length / 1024)
    console.log(`[upload] ${savedKB}KB → ${webpKB}KB WebP (${Math.round((1 - webp.length / raw.length) * 100)}% smaller) → R2 key=${key}`)

    return NextResponse.json({ url, productId: safeId })
  } catch (err: any) {
    console.error("[upload] error:", err.message)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
