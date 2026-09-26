#!/usr/bin/env node
// verify-and-update-r2.mjs
// Run: node verify-and-update-r2.mjs

import { S3Client, ListObjectsV2Command } from "@aws-sdk/client-s3"
import { readFileSync } from "fs"
import pg from "pg"

// Load env
const envPath = "/var/www/dashpos.payroo.xyz/.env.local"
const env = {}
readFileSync(envPath, "utf8").split("\n").forEach(line => {
  const [k, ...v] = line.split("=")
  if (k && v.length) env[k.trim()] = v.join("=").trim().replace(/^"|"$/g, "")
})

const ACCOUNT_ID = env.R2_ACCOUNT_ID
const ACCESS_KEY = env.R2_ACCESS_KEY_ID
const SECRET_KEY = env.R2_SECRET_ACCESS_KEY
const BUCKET = env.R2_BUCKET_NAME ?? "payroo-images"
const PUBLIC_URL = (env.R2_PUBLIC_URL ?? "https://images.payroo.xyz").replace(/\/$/, "")
const DB_URL = env.DATABASE_URL

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: ACCESS_KEY, secretAccessKey: SECRET_KEY },
})

// 1. List all objects in R2
console.log("=== Checking R2 bucket contents ===")
const listed = await r2.send(new ListObjectsV2Command({ Bucket: BUCKET }))
const r2Keys = new Set((listed.Contents ?? []).map(o => o.Key))
console.log(`R2 has ${r2Keys.size} objects:`)
for (const k of r2Keys) console.log(`  ✅ ${k}`)

// 2. Connect to DB
const client = new pg.Client({ connectionString: DB_URL })
await client.connect()

// 3. Get all /api/image/ URLs from DB
const { rows } = await client.query(`
  SELECT id, "imageUrl" FROM products 
  WHERE "imageUrl" LIKE '/api/image/%'
  ORDER BY "imageUrl"
`)
console.log(`\n=== DB has ${rows.length} products with /api/image/ URLs ===`)

let updated = 0
let missing = 0
let alreadyR2 = 0

for (const row of rows) {
  const filename = row.imageUrl.replace("/api/image/", "")
  const newUrl = `${PUBLIC_URL}/${filename}`

  if (r2Keys.has(filename)) {
    // File is in R2 — update DB URL
    await client.query(`UPDATE products SET "imageUrl" = $1 WHERE id = $2`, [newUrl, row.id])
    console.log(`  ✅ Updated: ${filename}`)
    updated++
  } else {
    // File not in R2 — mark as missing (will show default placeholder)
    console.log(`  ❌ Missing from R2: ${filename}`)
    missing++
  }
}

// 4. Also update any absolute old-host /api/image/ URLs
const { rows: absRows } = await client.query(`
  SELECT id, "imageUrl" FROM products 
  WHERE "imageUrl" LIKE '%/api/image/%' AND "imageUrl" NOT LIKE '/api/image/%'
`)
for (const row of absRows) {
  const filename = row.imageUrl.split("/api/image/")[1]
  if (!filename) continue
  const newUrl = `${PUBLIC_URL}/${filename}`
  await client.query(`UPDATE products SET "imageUrl" = $1 WHERE id = $2`, [newUrl, row.id])
  console.log(`  ✅ Fixed absolute URL: ${filename}`)
  updated++
}

await client.end()

console.log(`\n=== Summary ===`)
console.log(`R2 objects:       ${r2Keys.size}`)
console.log(`DB URLs updated:  ${updated}`)
console.log(`Missing (lost):   ${missing}`)
console.log(`\nAll available images now point to: ${PUBLIC_URL}/<filename>`)
console.log("Missing images will show the default placeholder — those files no longer exist on any server.")
