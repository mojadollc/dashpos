#!/usr/bin/env node
// migrate-images-to-r2.mjs
// Run on server: node migrate-images-to-r2.mjs

import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3"
import { readFileSync, readdirSync } from "fs"
import { join } from "path"
import { readFileSync as readEnv } from "fs"

// Load env
const envPath = "/var/www/dashpos.payroo.xyz/.env.local"
const env = {}
try {
  readEnv(envPath, "utf8").split("\n").forEach(line => {
    const [k, ...v] = line.split("=")
    if (k && v.length) env[k.trim()] = v.join("=").trim().replace(/^"|"$/g, "")
  })
} catch {}

const ACCOUNT_ID = env.R2_ACCOUNT_ID
const ACCESS_KEY = env.R2_ACCESS_KEY_ID
const SECRET_KEY = env.R2_SECRET_ACCESS_KEY
const BUCKET = env.R2_BUCKET_NAME ?? "payroo-images"
const PUBLIC_URL = (env.R2_PUBLIC_URL ?? "https://images.payroo.xyz").replace(/\/$/, "")
const IMAGE_DIR = "/var/www/dashpos.payroo.xyz/inventory/products/images"

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: ACCESS_KEY, secretAccessKey: SECRET_KEY },
})

const files = readdirSync(IMAGE_DIR).filter(f => f.endsWith(".jpg") || f.endsWith(".png") || f.endsWith(".webp"))
console.log(`Found ${files.length} images to migrate`)

for (const file of files) {
  try {
    const buffer = readFileSync(join(IMAGE_DIR, file))
    await r2.send(new PutObjectCommand({
      Bucket: BUCKET,
      Key: file,
      Body: buffer,
      ContentType: "image/jpeg",
      CacheControl: "public, max-age=31536000, immutable",
    }))
    console.log(`✅ ${file} → ${PUBLIC_URL}/${file}`)
  } catch (err) {
    console.error(`❌ ${file}: ${err.message}`)
  }
}

console.log("\nMigration complete.")
console.log(`Images now at: ${PUBLIC_URL}/<filename>`)
