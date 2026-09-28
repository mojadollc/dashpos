#!/usr/bin/env node
// migrate-images-to-r2.mjs
// Run on server: node scripts/migrate-images-to-r2.mjs
//
// What it does:
//   1. data: base64 images  → upload to R2, update DB with R2 URL
//   2. /api/image/ paths    → null out (files never existed on disk)
//   3. Firebase / R2 URLs   → untouched

import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3"
import { readFileSync } from "fs"
import pg from "pg"

// ── Load .env.local ──────────────────────────────────────────────────────────
const envPath = "/var/www/dashpos.payroo.xyz/.env.local"
const env = {}
try {
  readFileSync(envPath, "utf8").split("\n").forEach(line => {
    const idx = line.indexOf("=")
    if (idx === -1) return
    const k = line.slice(0, idx).trim()
    const v = line.slice(idx + 1).trim().replace(/^"|"$/g, "")
    if (k) env[k] = v
  })
} catch (e) {
  console.error("Could not load .env.local:", e.message)
  process.exit(1)
}

const ACCOUNT_ID = env.R2_ACCOUNT_ID
const ACCESS_KEY = env.R2_ACCESS_KEY_ID
const SECRET_KEY = env.R2_SECRET_ACCESS_KEY
const BUCKET     = env.R2_BUCKET_NAME ?? "payroo-images"
const PUBLIC_URL = (env.R2_PUBLIC_URL ?? "https://images.payroo.xyz").replace(/\/$/, "")
const DB_URL     = env.DATABASE_URL

if (!ACCOUNT_ID || !ACCESS_KEY || !SECRET_KEY) {
  console.error("Missing R2 credentials in .env.local (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY)")
  process.exit(1)
}
if (!DB_URL) {
  console.error("Missing DATABASE_URL in .env.local")
  process.exit(1)
}

// ── R2 client ────────────────────────────────────────────────────────────────
const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: ACCESS_KEY, secretAccessKey: SECRET_KEY },
})

// ── DB client ────────────────────────────────────────────────────────────────
const db = new pg.Client({ connectionString: DB_URL })
await db.connect()

// ── Fetch all products with non-null imageUrl ────────────────────────────────
const { rows } = await db.query(
  `SELECT id, "imageUrl" FROM public.products WHERE "imageUrl" IS NOT NULL`
)
console.log(`\nTotal products with imageUrl: ${rows.length}`)

let nulled = 0, uploaded = 0, skipped = 0, errors = 0

for (const row of rows) {
  const { id, imageUrl } = row

  // ── Case 1: /api/image/ — files never existed, null out ───────────────────
  if (imageUrl.startsWith("/api/image/") || imageUrl.includes("/api/image/")) {
    await db.query(`UPDATE public.products SET "imageUrl" = NULL WHERE id = $1`, [id])
    console.log(`🗑  [${id}] /api/image/ → NULL`)
    nulled++
    continue
  }

  // ── Case 2: data: base64 — upload to R2 ───────────────────────────────────
  if (imageUrl.startsWith("data:")) {
    try {
      const match = imageUrl.match(/^data:(image\/\w+);base64,(.+)$/)
      if (!match) { console.warn(`⚠️  [${id}] Unrecognised data: format, skipping`); skipped++; continue }

      const mime   = match[1]                          // e.g. image/jpeg
      const ext    = mime.split("/")[1].replace("jpeg", "jpg")
      const buffer = Buffer.from(match[2], "base64")
      const key    = `legacy_${id}_${Date.now()}.${ext}`

      await r2.send(new PutObjectCommand({
        Bucket: BUCKET,
        Key: key,
        Body: buffer,
        ContentType: mime,
        CacheControl: "public, max-age=31536000, immutable",
      }))

      const newUrl = `${PUBLIC_URL}/${key}`
      await db.query(`UPDATE public.products SET "imageUrl" = $1 WHERE id = $2`, [newUrl, id])
      console.log(`✅ [${id}] base64 (${Math.round(buffer.length / 1024)}KB) → ${newUrl}`)
      uploaded++
    } catch (err) {
      console.error(`❌ [${id}] base64 upload failed: ${err.message}`)
      errors++
    }
    continue
  }

  // ── Case 3: Firebase Storage URL — fetch and re-upload to R2 ───────────────
  if (imageUrl.includes("firebasestorage.googleapis.com")) {
    try {
      const res = await fetch(imageUrl)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const mime = res.headers.get("content-type") || "image/jpeg"
      const ext = mime.split("/")[1]?.replace("jpeg", "jpg") || "jpg"
      const buffer = Buffer.from(await res.arrayBuffer())
      const key = `legacy_firebase_${id}_${Date.now()}.${ext}`

      await r2.send(new PutObjectCommand({
        Bucket: BUCKET,
        Key: key,
        Body: buffer,
        ContentType: mime,
        CacheControl: "public, max-age=31536000, immutable",
      }))

      const newUrl = `${PUBLIC_URL}/${key}`
      await db.query(`UPDATE public.products SET "imageUrl" = $1 WHERE id = $2`, [newUrl, id])
      console.log(`✅ [${id}] firebase (${Math.round(buffer.length / 1024)}KB) → ${newUrl}`)
      uploaded++
    } catch (err) {
      console.error(`❌ [${id}] firebase fetch/upload failed: ${err.message}`)
      errors++
    }
    continue
  }

  // ── Case 4: already R2 — leave alone ─────────────────────────────────────
  skipped++
}

await db.end()

console.log(`
── Migration complete ──────────────────────────────
  Nulled  (broken /api/image/): ${nulled}
  Uploaded (base64 → R2):       ${uploaded}
  Skipped  (already R2):        ${skipped}
  Errors:                       ${errors}
────────────────────────────────────────────────────`)
