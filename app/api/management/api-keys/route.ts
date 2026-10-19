import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/client"
import fs from "fs"
import path from "path"

const ADMIN_ID  = "__admin__"
const ENV_PATH  = path.resolve(process.cwd(), ".env")

// Keys we manage and their corresponding env var names
const KEY_ENV_MAP: Record<string, string> = {
  paymongo_secret_key:     "PAYMONGO_SECRET_KEY",
  paymongo_public_key:     "NEXT_PUBLIC_PAYMONGO_PUBLIC_KEY",
  paymongo_wallet_account: "PAYMONGO_WALLET_ACCOUNT",
  paymongo_wallet_name:    "PAYMONGO_WALLET_NAME",
  paymongo_webhook_id:     "PAYMONGO_WEBHOOK_ID",
  paymongo_webhook_secret: "PAYMONGO_WEBHOOK_SECRET",
  xendit_secret_key:       "XENDIT_SECRET_KEY",
  xendit_webhook_token:    "XENDIT_WEBHOOK_TOKEN",
  hitpay_api_key:          "HITPAY_API_KEY",
  hitpay_api_url:          "HITPAY_API_URL",
  smtp_user:               "SMTP_USER",
  smtp_pass:               "SMTP_PASS",
  payout_provider:         "PAYOUT_PROVIDER",
  app_logo_url:            "APP_LOGO_URL",
}

function envDefaults(): Record<string, string> {
  return {
    paymongo_secret_key:     process.env.PAYMONGO_SECRET_KEY                ?? "",
    paymongo_public_key:     process.env.NEXT_PUBLIC_PAYMONGO_PUBLIC_KEY    ?? "",
    paymongo_wallet_account: process.env.PAYMONGO_WALLET_ACCOUNT            ?? "",
    paymongo_wallet_name:    process.env.PAYMONGO_WALLET_NAME               ?? "",
    xendit_secret_key:       process.env.XENDIT_SECRET_KEY                  ?? "",
    xendit_webhook_token:    process.env.XENDIT_WEBHOOK_TOKEN               ?? "",
    hitpay_api_key:          process.env.HITPAY_API_KEY                     ?? "",
    hitpay_api_url:          process.env.HITPAY_API_URL                     ?? "https://api.hit-pay.com/v1",
    smtp_user:               process.env.SMTP_USER                          ?? "",
    smtp_pass:               process.env.SMTP_PASS                          ?? "",
    payout_provider:         process.env.PAYOUT_PROVIDER                    ?? "xendit",
    app_logo_url:            process.env.APP_LOGO_URL                       ?? "",
  }
}

// Read current .env file and parse into a key→value map
function readEnvFile(): Record<string, string> {
  try {
    const content = fs.readFileSync(ENV_PATH, "utf-8")
    const result: Record<string, string> = {}
    for (const line of content.split("\n")) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith("#")) continue
      const eq = trimmed.indexOf("=")
      if (eq === -1) continue
      const k = trimmed.slice(0, eq).trim()
      const v = trimmed.slice(eq + 1).trim().replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1")
      result[k] = v
    }
    return result
  } catch { return {} }
}

// Write updated values back to .env file, preserving all other lines
function writeEnvFile(updates: Record<string, string>): void {
  try {
    let content = fs.readFileSync(ENV_PATH, "utf-8")
    for (const [envKey, value] of Object.entries(updates)) {
      const escaped = value.includes(" ") || value.includes("#") ? `"${value}"` : value
      const regex   = new RegExp(`^(${envKey}=.*)$`, "m")
      if (regex.test(content)) {
        content = content.replace(regex, `${envKey}=${escaped}`)
      } else {
        content = content.trimEnd() + `\n${envKey}=${escaped}\n`
      }
    }
    fs.writeFileSync(ENV_PATH, content, "utf-8")
  } catch (e) {
    console.error("[api-keys] Failed to write .env:", e)
  }
}

// Try to read from DB (admin_config table), return null if table doesn't exist
async function readFromDB(): Promise<Record<string, string> | null> {
  try {
    const row = await (prisma as any).adminConfig.findUnique({ where: { id: ADMIN_ID } })
    if (row?.config && Object.keys(row.config).length > 0) {
      return row.config as Record<string, string>
    }
    return null
  } catch { return null }
}

// Try to write to DB, silently ignore if table doesn't exist
async function writeToDB(config: Record<string, string>): Promise<void> {
  try {
    await (prisma as any).adminConfig.upsert({
      where:  { id: ADMIN_ID },
      create: { id: ADMIN_ID, config },
      update: { config },
    })
  } catch { /* table may not exist yet — .env is the fallback */ }
}

export async function GET() {
  try {
    // Priority: DB → .env file → process.env defaults
    const dbConfig = await readFromDB()
    if (dbConfig && Object.keys(dbConfig).length > 0) {
      return NextResponse.json({ data: { ...envDefaults(), ...dbConfig } })
    }
    // Fall back to reading directly from .env file
    const envFile = readEnvFile()
    const merged  = envDefaults()
    for (const [field, envKey] of Object.entries(KEY_ENV_MAP)) {
      if (envFile[envKey]) merged[field] = envFile[envKey]
    }
    return NextResponse.json({ data: merged })
  } catch {
    return NextResponse.json({ data: envDefaults() })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const incoming = await req.json() as Record<string, string>

    // 1. Write to .env file (primary — survives restarts without migration)
    const envUpdates: Record<string, string> = {}
    for (const [field, envKey] of Object.entries(KEY_ENV_MAP)) {
      if (incoming[field] !== undefined) envUpdates[envKey] = incoming[field]
    }
    if (Object.keys(envUpdates).length > 0) writeEnvFile(envUpdates)

    // 2. Update process.env immediately (current process picks it up now)
    for (const [envKey, value] of Object.entries(envUpdates)) {
      process.env[envKey] = value
    }

    // 3. Also persist to DB if table exists (best-effort)
    const existing  = await readFromDB()
    const merged    = { ...(existing ?? {}), ...incoming }
    await writeToDB(merged)

    return NextResponse.json({ ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
