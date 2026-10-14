import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "crypto"
import { prisma } from "@/lib/db/client"

const PAYMONGO_BASE  = "https://api.paymongo.com"
const ADMIN_ID       = "__admin__"
// PayMongo wallet BIC — always this for source_account
const PAYMONGO_BIC   = "PAEYPHM2XXX"

async function getConfig(): Promise<{ secret: string; walletAccountNumber: string; walletAccountName: string }> {
  try {
    const row = await (prisma as any).adminConfig.findUnique({ where: { id: ADMIN_ID } })
    const cfg = (row?.config ?? {}) as Record<string, string>
    return {
      secret:              cfg.paymongo_secret_key        || process.env.PAYMONGO_SECRET_KEY        || "",
      walletAccountNumber: cfg.paymongo_wallet_account    || process.env.PAYMONGO_WALLET_ACCOUNT    || "",
      walletAccountName:   cfg.paymongo_wallet_name       || process.env.PAYMONGO_WALLET_NAME       || "MOJADOO ECOMM ONLINE SHOP",
    }
  } catch {
    return {
      secret:              process.env.PAYMONGO_SECRET_KEY     || "",
      walletAccountNumber: process.env.PAYMONGO_WALLET_ACCOUNT || "",
      walletAccountName:   process.env.PAYMONGO_WALLET_NAME    || "MOJADOO ECOMM ONLINE SHOP",
    }
  }
}

const auth = (secret: string) =>
  "Basic " + Buffer.from(secret + ":").toString("base64")

// Real BIC codes from GET /v1/wallets/receiving_institutions?provider=instapay
// These are the official PayMongo-verified BIC codes
const BIC_MAP: Record<string, string> = {
  // Major banks
  bdo:        "BNORPHMMXXX",
  bpi:        "BOPIPHMMXXX",
  metrobank:  "MBTCPHMMXXX",
  unionbank:  "UBPHPHMMXXX",
  landbank:   "TLBPPHMMXXX",
  pnb:        "PNBMPHMMTOD",
  rcbc:       "RCBCPHMMXXX",
  chinabank:  "CHBKPHMMXXX",
  security:   "SETCPHMMXXX",
  eastwest:   "EWBCPHMMXXX",
  psbank:     "PHSBPHMMXXX",
  robinsons:  "ROBPPHMQXXX",
  ucpb:       "UCPBPHMMXXX",
  pbcom:      "CPHIPHMMXXX",
  dbp:        "DBPHPHMMXXX",
  maybank:    "MBBEPHMMXXX",
  hsbc:       "HSBCPHMMXXX",
  scb:        "SCBLPHMMXXX",
  ctbc:       "CTCBPHMMXXX",
  // E-wallets / digital banks
  gcash:      "GXCHPHM2XXX",
  maya:       "MYDBPHM2XXX",   // Maya Bank
  paymaya:    "PAPHPHM1XXX",   // Maya Philippines (wallet)
  shopeepay:  "SHPHPHM2XXX",
  grabpay:    "GPNEPHM2XXX",
  seabank:    "LAUIPHM2XXX",   // MariBank / SeaBank
  tonik:      "TDBIPHM2XXX",
  cimb:       "CIPHPHMMXXX",
  gotyme:     "GOTYPHM2XXX",
  unobank:    "UNOBPHM2XXX",
  coinsph:    "DCPHPHM1XXX",
  // BDO Network Bank
  bdonetwork: "ONNRPHM1XXX",
  // BPI Direct BanKo
  banko:      "BPDIPHM1XXX",
}

const WALLET_IDS = new Set([
  "gcash", "maya", "paymaya", "shopeepay", "grabpay",
  "seabank", "tonik", "cimb", "gotyme", "unobank", "coinsph",
])

const normalizePhone = (num: string) => {
  const d = num.replace(/\D/g, "")
  if (d.startsWith("63")) return d
  if (d.startsWith("0"))  return "63" + d.slice(1)
  if (d.length === 10)    return "63" + d
  return d
}

function friendlyError(status: number, code: string, detail: string, secret: string): string {
  if (status === 401)
    return "Invalid PayMongo API key. Please update your live secret key in Settings → API Keys."
  if (status === 403 || code === "access_denied") {
    if (secret.startsWith("sk_test_"))
      return "Send Money requires a PayMongo LIVE key — test keys do not support transfers. Go to Settings → API Keys and enter your sk_live_... key."
    return "Send Money (Transfers) is not yet enabled on your PayMongo account. Contact PayMongo support to activate it."
  }
  if (code === "insufficient_balance")
    return "Insufficient PayMongo wallet balance. Please top up your PayMongo account."
  if (code === "invalid_account" || code === "account_not_found")
    return "Recipient account not found. Please verify the account number and bank."
  if (code === "channel_unavailable")
    return "This bank/wallet is temporarily unavailable. Please try again later."
  if (detail?.toLowerCase().includes("wallet_account_number"))
    return "Your PayMongo wallet account number is not configured. Go to Settings → API Keys and add your wallet account number."
  return detail || `Transfer failed (HTTP ${status})`
}

export async function POST(req: NextRequest) {
  try {
    const { secret, walletAccountNumber, walletAccountName } = await getConfig()

    if (!secret)
      return NextResponse.json({ error: "PayMongo secret key is not configured. Go to Settings → API Keys." }, { status: 500 })

    const body = await req.json()
    const { channel, accountNumber, accountName, amount, purpose, remarks, method, qrData } = body

    if (!amount || Number(amount) < 1)
      return NextResponse.json({ error: "Minimum send amount is ₱1." }, { status: 400 })

    let resolvedChannel = (channel as string)?.toLowerCase()
    let resolvedAccount = accountNumber as string
    let resolvedName    = accountName as string

    if (qrData) {
      const parsed = parseQRPh(qrData)
      if (!parsed)
        return NextResponse.json({ error: "Invalid QRPh code. Could not parse recipient details." }, { status: 400 })
      resolvedChannel = parsed.channel
      resolvedAccount = parsed.accountNumber
      resolvedName    = parsed.name ?? accountName ?? "Recipient"
    }

    if (!resolvedChannel || !resolvedAccount || !resolvedName)
      return NextResponse.json({ error: "Missing channel, account number, or account name." }, { status: 400 })

    const bic = BIC_MAP[resolvedChannel]
    if (!bic)
      return NextResponse.json({ error: `Unsupported bank/wallet: ${resolvedChannel}` }, { status: 400 })

    const isWallet   = WALLET_IDS.has(resolvedChannel)
    const acctNum    = isWallet ? normalizePhone(resolvedAccount) : resolvedAccount.replace(/\D/g, "")
    const amountCents = Math.round(Number(amount) * 100)
    // InstaPay for wallets and instant, PESONet for batch/next-day
    const provider   = method === "pesonet" ? "pesonet" : "instapay"

    // POST /v2/batch_transfers — single transfer in the array
    const payload = {
      transfers: [
        {
          source_account: {
            number: walletAccountNumber || undefined,
            name:   walletAccountName,
            bic:    PAYMONGO_BIC,
          },
          destination_account: {
            number: acctNum,
            name:   resolvedName,
            bic:    bic,
          },
          amount:       amountCents,
          currency:     "PHP",
          provider:     provider,
          description:  remarks || purpose || "Send funds",
          reference_id: randomUUID(),
          callback_url: process.env.NEXT_PUBLIC_APP_URL
            ? `${process.env.NEXT_PUBLIC_APP_URL}/api/paymongo/webhook`
            : undefined,
        },
      ],
    }

    const res = await fetch(`${PAYMONGO_BASE}/v2/batch_transfers`, {
      method:  "POST",
      headers: {
        "Authorization": auth(secret),
        "Content-Type":  "application/json",
      },
      body: JSON.stringify(payload),
    })

    const text = await res.text()
    let data: any = null
    try { data = JSON.parse(text) } catch { /* raw */ }

    if (!res.ok) {
      const errObj  = data?.errors?.[0] ?? {}
      const code    = errObj.code   ?? ""
      const detail  = errObj.detail ?? data?.message ?? ""
      return NextResponse.json(
        { error: friendlyError(res.status, code, detail, secret), code, raw: data },
        { status: res.status }
      )
    }

    const transfer = data?.transfers?.[0]
    return NextResponse.json({
      ok:       true,
      id:       transfer?.id,
      status:   transfer?.status,   // pending | succeeded | failed
      amount:   transfer?.amount,
      provider: transfer?.provider,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Unexpected server error." }, { status: 500 })
  }
}

function parseQRPh(qr: string): { channel: string; accountNumber: string; name?: string } | null {
  try {
    const extract = (tag: string, src: string): string | null => {
      const idx = src.indexOf(tag)
      if (idx === -1) return null
      const len = parseInt(src.slice(idx + tag.length, idx + tag.length + 2), 10)
      return src.slice(idx + tag.length + 2, idx + tag.length + 2 + len)
    }
    const name       = extract("59", qr) ?? undefined
    const gcashBlock = extract("26", qr)
    if (gcashBlock) { const a = extract("01", gcashBlock); if (a) return { channel: "gcash", accountNumber: a, name } }
    const mayaBlock  = extract("27", qr)
    if (mayaBlock)  { const a = extract("01", mayaBlock);  if (a) return { channel: "maya",  accountNumber: a, name } }
    const instaBlock = extract("28", qr)
    if (instaBlock) { const a = extract("01", instaBlock); if (a) return { channel: "bpi",   accountNumber: a, name } }
    return null
  } catch { return null }
}
