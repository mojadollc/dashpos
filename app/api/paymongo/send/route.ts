import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "crypto"

const PAYMONGO_SECRET = process.env.PAYMONGO_SECRET_KEY ?? "sk_test_wiSr3DaukMZsLh8dPSfboJXA"
const PAYMONGO_BASE   = "https://api.paymongo.com/v1"

const authHeader = () => ({
  "Authorization": "Basic " + Buffer.from(PAYMONGO_SECRET + ":").toString("base64"),
  "Content-Type":  "application/json",
})

// PayMongo channel map
const WALLET_CHANNELS: Record<string, string> = {
  gcash:     "gcash",
  maya:      "paymaya",
  paymaya:   "paymaya",
  grabpay:   "grab_pay",
  shopeepay: "shopeepay",
}
const BANK_CHANNELS: Record<string, string> = {
  bpi:       "bpi",
  bdo:       "bdo",
  unionbank: "ubp",
  metrobank: "metrobank",
  rcbc:      "rcbc",
  chinabank: "chinabank",
  landbank:  "landbank",
  pnb:       "pnb",
}

const normalizePhone = (num: string) => {
  const d = num.replace(/\D/g, "")
  if (d.startsWith("63")) return "+" + d
  if (d.startsWith("0"))  return "+63" + d.slice(1)
  return "+63" + d
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { channel, accountNumber, accountName, amount, purpose, qrData } = body

    if (!amount || amount < 1)
      return NextResponse.json({ error: "Minimum send amount is ₱1" }, { status: 400 })

    // QR flow: parse QRPh data and extract account info
    let resolvedChannel = channel
    let resolvedAccount = accountNumber
    let resolvedName    = accountName

    if (qrData) {
      // QRPh EMVCo format — extract merchant name and account from QR string
      const parsed = parseQRPh(qrData)
      if (!parsed) return NextResponse.json({ error: "Invalid QRPh code" }, { status: 400 })
      resolvedChannel = parsed.channel
      resolvedAccount = parsed.accountNumber
      resolvedName    = parsed.name ?? accountName ?? "Recipient"
    }

    if (!resolvedChannel || !resolvedAccount)
      return NextResponse.json({ error: "Missing channel or account number" }, { status: 400 })

    const isWallet = resolvedChannel in WALLET_CHANNELS
    const isBank   = resolvedChannel in BANK_CHANNELS
    if (!isWallet && !isBank)
      return NextResponse.json({ error: `Unsupported channel: ${resolvedChannel}` }, { status: 400 })

    const pmChannel = isWallet ? WALLET_CHANNELS[resolvedChannel] : BANK_CHANNELS[resolvedChannel]
    const acctNum   = isWallet ? normalizePhone(resolvedAccount) : resolvedAccount.replace(/\D/g, "")

    const disbursementBody = {
      data: {
        attributes: {
          amount:       Math.round(amount * 100), // centavos
          currency:     "PHP",
          channel:      pmChannel,
          account_number: acctNum,
          account_name:   resolvedName ?? "Recipient",
          remarks:        purpose ?? "Send funds",
          reference_id:   randomUUID(),
        },
      },
    }

    const res = await fetch(`${PAYMONGO_BASE}/disbursements`, {
      method:  "POST",
      headers: authHeader(),
      body:    JSON.stringify(disbursementBody),
    })

    const text = await res.text()
    let data: any = null
    try { data = JSON.parse(text) } catch {}

    if (!res.ok) {
      const msg = data?.errors?.[0]?.detail ?? data?.message ?? `HTTP ${res.status}`
      let friendly = msg
      if (res.status === 401 || res.status === 403) friendly = "PayMongo API key invalid or missing disbursement permission."
      else if (String(msg).toLowerCase().includes("insufficient")) friendly = "Insufficient PayMongo balance. Please top up."
      else if (String(msg).toLowerCase().includes("invalid")) friendly = "Invalid account number or mobile number."
      return NextResponse.json({ error: friendly, raw: data }, { status: res.status })
    }

    return NextResponse.json({ ok: true, disbursement: data?.data })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// Minimal QRPh (EMVCo) parser — extracts account number and channel hint
function parseQRPh(qr: string): { channel: string; accountNumber: string; name?: string } | null {
  try {
    // QRPh stores data as TLV (Tag-Length-Value) strings
    // Tag 26-51 = merchant account info, tag 59 = merchant name
    const extract = (tag: string, src: string): string | null => {
      const idx = src.indexOf(tag)
      if (idx === -1) return null
      const len = parseInt(src.slice(idx + tag.length, idx + tag.length + 2), 10)
      return src.slice(idx + tag.length + 2, idx + tag.length + 2 + len)
    }

    const name = extract("59", qr) ?? undefined

    // Tag 26 = GCash, 27 = Maya, 28 = InstaPay/bank
    // Sub-tag 01 = account number within merchant account info block
    const gcashBlock = extract("26", qr)
    if (gcashBlock) {
      const acct = extract("01", gcashBlock)
      if (acct) return { channel: "gcash", accountNumber: acct, name }
    }

    const mayaBlock = extract("27", qr)
    if (mayaBlock) {
      const acct = extract("01", mayaBlock)
      if (acct) return { channel: "maya", accountNumber: acct, name }
    }

    // Generic InstaPay / bank QR
    const instaBlock = extract("28", qr)
    if (instaBlock) {
      const acct = extract("01", instaBlock)
      if (acct) return { channel: "bpi", accountNumber: acct, name } // default to bpi; UI can override
    }

    return null
  } catch {
    return null
  }
}
