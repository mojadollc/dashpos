"use client"

import { useState, useEffect, useRef, useCallback, useMemo, memo } from "react"
import { useRouter } from "next/navigation"
import {
  Settings,
  History,
  ArrowDownToLine,
  ArrowUpFromLine,
  Signal,
  Calendar,
  Zap,
  Smartphone,
  Send,
  RefreshCw,
  QrCode,
  Upload,
  ChevronDown,
  CheckCircle2,
  AlertCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TransactionForm } from "@/components/ewallet/transaction-form"
import { TransactionHistory } from "@/components/ewallet/transaction-history"
import { CommissionSettingsDialog } from "@/components/ewallet/commission-settings-dialog"
import { BottomSheet } from "@/components/ui/bottom-sheet"
import { MobileAppShell, MobileCard, MobileSectionHeader } from "@/components/mobile-app-shell"
import { getStoreId } from "@/lib/store-id"
import { todayStartPH, todayEndPH, toPHDateString, startOfDayPH } from "@/lib/ph-time"
import type { EWalletTransaction, CommissionSettings } from "@/lib/types"
import { useSubscription } from "@/hooks/use-subscription"

type Period = "today" | "week" | "month" | "all"
type ActiveSheet = "none" | "cashin" | "cashout" | "send"

const BANK_LIST = [
  { id: "bdo",         label: "BDO Unibank",              color: "#003087" },
  { id: "bpi",         label: "Bank of the Philippine Islands (BPI)", color: "#C8102E" },
  { id: "metrobank",   label: "Metrobank",                color: "#003087" },
  { id: "unionbank",   label: "UnionBank of the Philippines", color: "#003087" },
  { id: "landbank",    label: "Land Bank of the Philippines", color: "#006400" },
  { id: "pnb",         label: "Philippine National Bank (PNB)", color: "#003087" },
  { id: "rcbc",        label: "Rizal Commercial Banking Corp (RCBC)", color: "#003087" },
  { id: "chinabank",   label: "China Banking Corporation", color: "#C8102E" },
  { id: "gcash",       label: "GCash",                    color: "#007DFF" },
  { id: "maya",        label: "Maya (PayMaya)",            color: "#00A651" },
  { id: "shopeepay",   label: "ShopeePay",                color: "#EE4D2D" },
  { id: "seabank",     label: "SeaBank Philippines",      color: "#2B5CE6" },
  { id: "tonik",       label: "Tonik Digital Bank",       color: "#6C2BD9" },
  { id: "cimb",        label: "CIMB Bank Philippines",    color: "#E30613" },
  { id: "eastwest",    label: "EastWest Bank",            color: "#003087" },
  { id: "psbank",      label: "PSBank",                   color: "#003087" },
  { id: "security",    label: "Security Bank",            color: "#E30613" },
]

const WALLET_IDS = new Set(["gcash", "maya", "shopeepay", "seabank", "tonik", "cimb"])

const PURPOSE_OPTIONS = [
  "Family Expenses",
  "Business Payment",
  "Salary / Payroll",
  "Loan Payment",
  "Bills Payment",
  "Online Purchase",
  "Rent Payment",
  "Other",
]

const SEND_METHODS = [
  { id: "instapay", label: "InstaPay", desc: "Send instantly, 24/7, with no fee.", badge: "Free" },
  { id: "pesonet",  label: "PESONet",  desc: "Free transfers. Same day if before 3 PM, next banking day after cut-off.", badge: "Free" },
]

const SendPayoutSheet = memo(function SendPayoutSheet({
  open, onClose, onSuccess,
}: { open: boolean; onClose: () => void; onSuccess: () => void }) {
  const [tab, setTab]           = useState<"send" | "qr">("send")
  const [amount, setAmount]     = useState("")
  const [bankId, setBankId]     = useState("")
  const [acctName, setAcctName] = useState("")
  const [acctNum, setAcctNum]   = useState("")
  const [method, setMethod]     = useState<"instapay" | "pesonet">("instapay")
  const [purpose, setPurpose]   = useState("")
  const [remarks, setRemarks]   = useState("")
  const [bankOpen, setBankOpen] = useState(false)
  const [qrText, setQrText]     = useState("")
  const [qrParsed, setQrParsed] = useState<{ channel: string; accountNumber: string; name?: string } | null>(null)
  const [qrAmount, setQrAmount] = useState("")
  const [dragOver, setDragOver] = useState(false)
  const fileRef                 = useRef<HTMLInputElement>(null)
  const [loading, setLoading]   = useState(false)
  const [result, setResult]     = useState<{ ok: boolean; msg: string } | null>(null)

  useEffect(() => {
    if (!open) {
      setTab("send"); setAmount(""); setBankId(""); setAcctName(""); setAcctNum("")
      setMethod("instapay"); setPurpose(""); setRemarks(""); setBankOpen(false)
      setQrText(""); setQrParsed(null); setQrAmount(""); setResult(null)
    }
  }, [open])

  const doSend = async (payload: object) => {
    setLoading(true); setResult(null)
    try {
      const res  = await fetch("/api/paymongo/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      const data = await res.json()
      if (res.ok) { setResult({ ok: true, msg: "Funds sent successfully!" }); onSuccess() }
      else         setResult({ ok: false, msg: data.error ?? "Send failed" })
    } catch { setResult({ ok: false, msg: "Network error. Please try again." }) }
    finally  { setLoading(false) }
  }

  const handleSend = () => {
    if (!bankId || !acctName || !acctNum || !amount || !purpose) return
    doSend({ channel: bankId, accountNumber: acctNum, accountName: acctName, amount: parseFloat(amount), purpose, remarks, method })
  }

  const handleQrSend = () => {
    if (!qrParsed || !qrAmount) return
    doSend({ qrData: qrText, amount: parseFloat(qrAmount), purpose: "QRPh send" })
  }

  const handleQrInput = (raw: string) => {
    setQrText(raw)
    setQrParsed(parseQRPhClient(raw))
  }

  const handleImageFile = (file: File) => {
    setQrText(`[Image: ${file.name}]`)
    setResult({ ok: false, msg: "QR image decode requires jsQR library. Please paste the QR string manually." })
  }

  const selectedBank = BANK_LIST.find(b => b.id === bankId)
  const isWallet     = bankId ? WALLET_IDS.has(bankId) : false
  const amtNum       = parseFloat(amount) || 0
  const canSend      = !loading && !!bankId && !!acctName && !!acctNum && amtNum > 0 && !!purpose
  const canQrSend    = !loading && !!qrParsed && parseFloat(qrAmount) > 0

  return (
    <BottomSheet open={open} onClose={onClose} title="Send Funds" description="Send money to bank accounts and e-wallets via InstaPay or PESONet.">
      <div className="space-y-0 pt-1">
        {/* Tab switcher */}
        <div className="flex gap-2 p-1 bg-muted/50 rounded-2xl mb-4">
          {(["send", "qr"] as const).map(t => (
            <button key={t} onClick={() => { setTab(t); setResult(null) }}
              className={`flex-1 h-10 rounded-xl text-[13px] font-black flex items-center justify-center gap-1.5 transition-all ${
                tab === t ? "bg-rose-500 text-white shadow-md" : "text-muted-foreground"
              }`}>
              {t === "send" ? <><Send className="h-3.5 w-3.5" />Send Funds</> : <><QrCode className="h-3.5 w-3.5" />Scan QR</>}
            </button>
          ))}
        </div>

        {tab === "send" && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-blue-50 border border-blue-100 px-4 py-3">
              <p className="text-[13px] font-black text-blue-800">Send funds to Local Bank</p>
              <p className="text-[11px] text-blue-600 mt-0.5">Send money to other bank accounts and e-wallets via InstaPay or PESONet.</p>
            </div>

            <p className="text-[11px] font-black text-muted-foreground uppercase tracking-widest">Recipient details</p>

            <div>
              <label className="text-[12px] font-bold text-foreground mb-1.5 block">Send amount</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[15px] font-black text-muted-foreground">₱</span>
                <input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" min="1"
                  className="w-full h-14 rounded-2xl border border-border bg-muted/30 pl-8 pr-4 text-[24px] font-black focus:outline-none focus:ring-2 focus:ring-rose-400 focus:bg-white" />
              </div>
              <p className="text-[11px] text-muted-foreground mt-1 ml-1">Available balance: ₱0.00</p>
            </div>

            <div>
              <label className="text-[12px] font-bold text-foreground mb-1.5 block">Account name</label>
              <input type="text" value={acctName} onChange={e => setAcctName(e.target.value)} placeholder="Enter account name"
                className="w-full h-12 rounded-2xl border border-border bg-muted/30 px-4 text-[14px] font-medium focus:outline-none focus:ring-2 focus:ring-rose-400 focus:bg-white" />
            </div>

            <div className="relative">
              <label className="text-[12px] font-bold text-foreground mb-1.5 block">Bank name</label>
              <button type="button" onClick={() => setBankOpen(v => !v)}
                className="w-full h-12 rounded-2xl border border-border bg-muted/30 px-4 text-[14px] font-medium flex items-center justify-between focus:outline-none focus:ring-2 focus:ring-rose-400">
                {selectedBank ? (
                  <span className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md flex items-center justify-center text-white text-[9px] font-black shrink-0"
                      style={{ background: selectedBank.color }}>{selectedBank.label.slice(0, 2)}</span>
                    <span className="truncate">{selectedBank.label}</span>
                  </span>
                ) : <span className="text-muted-foreground">Select a bank</span>}
                <ChevronDown className={`h-4 w-4 text-muted-foreground shrink-0 transition-transform ${bankOpen ? "rotate-180" : ""}`} />
              </button>
              {bankOpen && (
                <div className="absolute z-50 top-full mt-1 left-0 right-0 bg-white border border-border rounded-2xl shadow-xl max-h-52 overflow-y-auto">
                  {BANK_LIST.map(b => (
                    <button key={b.id} type="button"
                      onClick={() => { setBankId(b.id); setBankOpen(false) }}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-[13px] font-medium hover:bg-muted/40 transition-colors ${bankId === b.id ? "bg-rose-50 text-rose-600 font-bold" : ""}`}>
                      <span className="w-6 h-6 rounded-lg flex items-center justify-center text-white text-[9px] font-black shrink-0"
                        style={{ background: b.color }}>{b.label.slice(0, 2)}</span>
                      {b.label}
                      {bankId === b.id && <CheckCircle2 className="h-4 w-4 ml-auto text-rose-500" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="text-[12px] font-bold text-foreground mb-1.5 block">Account number</label>
              <input type={isWallet ? "tel" : "text"} inputMode="numeric" value={acctNum} onChange={e => setAcctNum(e.target.value)}
                placeholder={isWallet ? "09XXXXXXXXX" : "Enter account number"}
                className="w-full h-12 rounded-2xl border border-border bg-muted/30 px-4 text-[14px] font-medium focus:outline-none focus:ring-2 focus:ring-rose-400 focus:bg-white" />
            </div>

            <div>
              <label className="text-[12px] font-bold text-foreground mb-2 block">Send via</label>
              <div className="space-y-2">
                {SEND_METHODS.map(m => (
                  <button key={m.id} type="button" onClick={() => setMethod(m.id as any)}
                    className={`w-full flex items-start gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-all ${
                      method === m.id ? "border-rose-500 bg-rose-50" : "border-border bg-muted/20"
                    }`}>
                    <div className={`mt-0.5 w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                      method === m.id ? "border-rose-500" : "border-muted-foreground/40"
                    }`}>
                      {method === m.id && <div className="w-2 h-2 rounded-full bg-rose-500" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-[13px] font-black ${method === m.id ? "text-rose-700" : "text-foreground"}`}>{m.label}</span>
                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-green-100 text-green-700">{m.badge}</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">{m.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[12px] font-bold text-foreground mb-1.5 block">Purpose of transfer</label>
              <div className="relative">
                <select value={purpose} onChange={e => setPurpose(e.target.value)}
                  className="w-full h-12 rounded-2xl border border-border bg-muted/30 px-4 pr-10 text-[14px] font-medium appearance-none focus:outline-none focus:ring-2 focus:ring-rose-400 focus:bg-white">
                  <option value="">Select an option</option>
                  {PURPOSE_OPTIONS.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
                <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              </div>
            </div>

            <div>
              <label className="text-[12px] font-bold text-foreground mb-1.5 block">Add remarks <span className="font-normal text-muted-foreground">(optional)</span></label>
              <input type="text" value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="e.g. For groceries"
                className="w-full h-12 rounded-2xl border border-border bg-muted/30 px-4 text-[14px] font-medium focus:outline-none focus:ring-2 focus:ring-rose-400 focus:bg-white" />
            </div>

            <div className="rounded-2xl bg-muted/40 border border-border/60 px-4 py-3 space-y-2">
              <p className="text-[11px] font-black text-muted-foreground uppercase tracking-widest">Transaction summary</p>
              <div className="flex justify-between text-[13px]">
                <span className="text-muted-foreground">Transfer amount</span>
                <span className="font-bold">₱{amtNum.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between text-[13px]">
                <span className="text-muted-foreground">Transfer fees</span>
                <span className="font-bold text-green-600">Free</span>
              </div>
              <div className="h-px bg-border/60" />
              <div className="flex justify-between text-[14px]">
                <span className="font-black">Total</span>
                <span className="font-black">₱{amtNum.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</span>
              </div>
            </div>

            {result && (
              <div className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 text-[13px] font-semibold ${
                result.ok ? "bg-green-50 border border-green-200 text-green-700" : "bg-red-50 border border-red-200 text-red-700"
              }`}>
                {result.ok ? <CheckCircle2 className="h-5 w-5 shrink-0" /> : <AlertCircle className="h-5 w-5 shrink-0" />}
                {result.msg}
              </div>
            )}

            <button onClick={handleSend} disabled={!canSend}
              className="w-full h-14 rounded-2xl bg-rose-500 text-white font-black text-[16px] flex items-center justify-center gap-2 disabled:opacity-40 shadow-lg shadow-rose-500/30">
              {loading ? <span className="animate-pulse">Sending...</span> : <><Send className="h-5 w-5" />Send ₱{amtNum > 0 ? amtNum.toLocaleString("en-PH", { minimumFractionDigits: 2 }) : "0.00"}</>}
            </button>
            <div className="h-4" />
          </div>
        )}

        {tab === "qr" && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-blue-50 border border-blue-100 px-4 py-3">
              <p className="text-[13px] font-black text-blue-800">Scan QRPh Code</p>
              <p className="text-[11px] text-blue-600 mt-0.5">Upload a QRPh image or paste the QR string to send funds.</p>
            </div>

            <div
              onDragOver={e => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={e => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) handleImageFile(f) }}
              onClick={() => fileRef.current?.click()}
              className={`relative flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed cursor-pointer transition-all py-10 ${
                dragOver ? "border-rose-400 bg-rose-50" : "border-border bg-muted/20 hover:bg-muted/40"
              }`}>
              <input ref={fileRef} type="file" accept="image/*" className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) handleImageFile(f) }} />
              <div className="w-14 h-14 rounded-2xl bg-muted/60 flex items-center justify-center">
                <Upload className="h-7 w-7 text-muted-foreground" />
              </div>
              <div className="text-center">
                <p className="text-[13px] font-bold text-foreground">or upload an image</p>
                <p className="text-[12px] text-muted-foreground mt-0.5">Drop an image here</p>
              </div>
              <p className="text-[11px] text-muted-foreground">or <span className="text-rose-500 font-bold">click to select a file</span> from your device</p>
              <p className="text-[10px] text-muted-foreground/60">Supports PNG, JPG, GIF</p>
            </div>

            <div>
              <label className="text-[12px] font-bold text-foreground mb-1.5 block">Or paste QR string manually</label>
              <textarea value={qrText} onChange={e => handleQrInput(e.target.value)}
                placeholder="Paste QRPh string here..."
                rows={3}
                className="w-full rounded-2xl border border-border bg-white px-4 py-3 text-[12px] font-mono focus:outline-none focus:ring-2 focus:ring-rose-400 resize-none" />
            </div>

            {qrParsed && (
              <div className="rounded-2xl bg-green-50 border border-green-200 px-4 py-3 space-y-1">
                <p className="text-[11px] font-black text-green-700 uppercase tracking-widest">QR Detected</p>
                <p className="text-[13px] font-semibold text-green-800">
                  {BANK_LIST.find(b => b.id === qrParsed.channel)?.label ?? qrParsed.channel} · {qrParsed.accountNumber}
                </p>
                {qrParsed.name && <p className="text-[12px] text-green-700">{qrParsed.name}</p>}
              </div>
            )}

            {qrParsed && (
              <div>
                <label className="text-[12px] font-bold text-foreground mb-1.5 block">Amount to Send</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[15px] font-black text-muted-foreground">₱</span>
                  <input type="number" value={qrAmount} onChange={e => setQrAmount(e.target.value)} placeholder="0.00" min="1"
                    className="w-full h-14 rounded-2xl border border-border bg-muted/30 pl-8 pr-4 text-[24px] font-black focus:outline-none focus:ring-2 focus:ring-rose-400 focus:bg-white" />
                </div>
              </div>
            )}

            {result && (
              <div className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 text-[13px] font-semibold ${
                result.ok ? "bg-green-50 border border-green-200 text-green-700" : "bg-red-50 border border-red-200 text-red-700"
              }`}>
                {result.ok ? <CheckCircle2 className="h-5 w-5 shrink-0" /> : <AlertCircle className="h-5 w-5 shrink-0" />}
                {result.msg}
              </div>
            )}

            <button onClick={handleQrSend} disabled={!canQrSend}
              className="w-full h-14 rounded-2xl bg-rose-500 text-white font-black text-[16px] flex items-center justify-center gap-2 disabled:opacity-40 shadow-lg shadow-rose-500/30">
              {loading ? <span className="animate-pulse">Sending...</span> : <><Send className="h-5 w-5" />Send ₱{parseFloat(qrAmount) > 0 ? parseFloat(qrAmount).toLocaleString("en-PH", { minimumFractionDigits: 2 }) : "0.00"}</>}
            </button>
            <div className="h-4" />
          </div>
        )}
      </div>
    </BottomSheet>
  )
})

// Client-side QRPh TLV parser (mirrors server-side logic)
function parseQRPhClient(qr: string): { channel: string; accountNumber: string; name?: string } | null {
  try {
    const extract = (tag: string, src: string): string | null => {
      const idx = src.indexOf(tag)
      if (idx === -1) return null
      const len = parseInt(src.slice(idx + tag.length, idx + tag.length + 2), 10)
      return src.slice(idx + tag.length + 2, idx + tag.length + 2 + len)
    }
    const name = extract("59", qr) ?? undefined
    const gcashBlock = extract("26", qr)
    if (gcashBlock) { const acct = extract("01", gcashBlock); if (acct) return { channel: "gcash", accountNumber: acct, name } }
    const mayaBlock = extract("27", qr)
    if (mayaBlock)  { const acct = extract("01", mayaBlock);  if (acct) return { channel: "maya",  accountNumber: acct, name } }
    const instaBlock = extract("28", qr)
    if (instaBlock) { const acct = extract("01", instaBlock); if (acct) return { channel: "bpi",   accountNumber: acct, name } }
    return null
  } catch { return null }
}

function getPeriodRange(period: Period): { start?: Date; end?: Date; max?: number } {
  const start = todayStartPH()
  const end   = todayEndPH()
  if (period === "today") return { start, end }
  if (period === "week")  { start.setUTCDate(start.getUTCDate() - 6); return { start, end } }
  if (period === "month") {
    // First day of current month in PH time
    const phStr = toPHDateString()
    const [y, m] = phStr.split("-").map(Number)
    return { start: new Date(`${y}-${String(m).padStart(2,"0")}-01T00:00:00+08:00`), end }
  }
  return { max: 50 }
}

export default function EWalletPage() {
  const router = useRouter()
  const [transactions, setTransactions] = useState<EWalletTransaction[]>([])
  const [cashinTransactions, setCashinTransactions] = useState<any[]>([])
  const [commissionSettings, setCommissionSettings] = useState<CommissionSettings | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const hasLoaded = useRef(false)
  const settingsLoadedRef = useRef(false)
  const [period, setPeriod] = useState<Period>("month")
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>("none")
  const [showUpgradeSheet, setShowUpgradeSheet] = useState(false)
  const [gbitsBalance, setGbitsBalance] = useState<number | null>(null)
  const [gbitsBalanceError, setGbitsBalanceError] = useState(false)
  const [gbitsBalanceLoading, setGbitsBalanceLoading] = useState(false)
  const [hitpayBalance, setHitpayBalance] = useState<number | null>(null)
  const [hitpayBalanceLoading, setHitpayBalanceLoading] = useState(false)
  const [hitpayBalanceError, setHitpayBalanceError] = useState(false)
  const allLimitRef = useRef(50)

  const storeId = getStoreId()
  const { features, tier } = useSubscription()
  // Store 8807 is the admin/owner store — always has full access
  const isAdminStore = storeId === "8807"
  // E-Load: admin store always on, others need gold tier
  const canUseELoad = isAdminStore || (features.ewallet === true && tier !== "basic")
  const needsUpgradeForELoad = !isAdminStore && tier === "basic"
  // HitPay payout: admin store only
  const canUseHitpay = isAdminStore

  const loadData = useCallback(async (opts?: { append?: boolean; nextLimit?: number }) => {
    const isAppend = opts?.append === true
    if (!hasLoaded.current && !isAppend) setIsLoading(true)
    if (isAppend) setIsLoadingMore(true)
    try {
      const storeId = getStoreId()
      if (!storeId) return
      const range = getPeriodRange(period)
      const params = new URLSearchParams({ storeId })
      if (range.start) params.set("from", toPHDateString(range.start))
      if (range.end)   params.set("to",   toPHDateString(range.end))

      const [txRes, csRes] = await Promise.all([
        fetch(`/api/ewallet-transactions?${params}`),
        settingsLoadedRef.current ? Promise.resolve(null) : fetch(`/api/commission-settings?storeId=${storeId}`),
      ])
      const { data: transactionsData } = await txRes.json()
      if (csRes) {
        const { data: settingsData } = await csRes.json()
        if (settingsData) { setCommissionSettings(settingsData); settingsLoadedRef.current = true }
      }
      setTransactions(transactionsData ?? [])
      setCashinTransactions([])
      setHasMore(false)
    } catch (error) {
      console.error("[ewallet] Error loading data:", error)
    } finally {
      hasLoaded.current = true
      setIsLoading(false)
      setIsLoadingMore(false)
    }
  }, [period])

  useEffect(() => {
    hasLoaded.current = false
    allLimitRef.current = 50
    loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period])

  const fetchHitpayBalance = () => {
    setHitpayBalanceLoading(true)
    setHitpayBalanceError(false)
    fetch("/api/hitpay/balance")
      .then(r => r.json())
      .then(d => {
        if (d.balance != null) {
          setHitpayBalance(d.balance)
          localStorage.setItem("hitpay_balance", String(d.balance))
        } else {
          setHitpayBalanceError(true)
        }
      })
      .catch(() => setHitpayBalanceError(true))
      .finally(() => setHitpayBalanceLoading(false))
  }

  useEffect(() => {
    const cached = localStorage.getItem("hitpay_balance")
    if (cached != null) setHitpayBalance(parseFloat(cached))
    fetchHitpayBalance()
  }, [])

  useEffect(() => {
    // Fetch per-store eload wallet balance
    const sid = getStoreId()
    if (sid && canUseELoad) {
      setGbitsBalanceLoading(true)
      fetch(`/api/eload-wallet?storeId=${sid}`)
        .then(r => r.json())
        .then(data => {
          if (data.balance != null) {
            setGbitsBalance(data.balance)
            setGbitsBalanceError(false)
          }
        })
        .catch(() => {})
        .finally(() => setGbitsBalanceLoading(false))
    }
  }, [canUseELoad])

  const handleLoadMore = () => {
    const next = allLimitRef.current + 50
    loadData({ append: true, nextLimit: next })
  }

  const calculateStats = () => {
    const todayStart = todayStartPH()
    const todayEnd   = todayEndPH()
    const todayTransactions = transactions.filter(t => {
      const d = new Date(t.createdAt as any)
      return d >= todayStart && d <= todayEnd
    })
    const totalProfit = transactions.reduce((sum, t) => sum + (t.commission || 0), 0)
    const todayProfit = todayTransactions.reduce((sum, t) => sum + (t.commission || 0), 0)
    const grossCashin = transactions.filter(t => t.type === "cashin").reduce((sum, t) => sum + t.amount, 0)
    const grossCashout = transactions.filter(t => t.type === "cashout").reduce((sum, t) => sum + t.amount, 0)
    const grossLoad = transactions.filter(t => t.type === "load").reduce((sum, t) => sum + t.amount, 0)
    return { totalProfit, todayProfit, totalTransactions: transactions.length, todayTransactionsCount: todayTransactions.length, grossCashin, grossCashout, grossLoad }
  }

  const stats = useMemo(() => calculateStats(), [transactions]) // eslint-disable-line react-hooks/exhaustive-deps
  const periodLabel = period === "today" ? "Today" : period === "week" ? "This Week" : period === "month" ? "This Month" : "All Time"
  const historyTitle = period === "today" ? "Today's Transactions" : `Transactions · ${periodLabel}`

  const onTxSuccess = () => {
    hasLoaded.current = false
    loadData()
    setActiveSheet("none")
  }

  const PeriodSelect = (
    <Select value={period} onValueChange={v => setPeriod(v as Period)}>
      <SelectTrigger className="w-full md:w-[200px] h-11 md:h-9 rounded-xl border border-border/60 bg-white/80 md:rounded-md md:border">
        <Calendar className="h-4 w-4 mr-2 shrink-0" />
        <SelectValue placeholder="Period" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="today">Today</SelectItem>
        <SelectItem value="week">This Week</SelectItem>
        <SelectItem value="month">This Month</SelectItem>
        <SelectItem value="all">All Time (paginated)</SelectItem>
      </SelectContent>
    </Select>
  )

  return (
    <MobileAppShell
      title="E-Wallet"
      subtitle="GCash & Maya services"
    >
      {/* ── MOBILE ── */}
      <div className="md:hidden -mx-4 -mt-4">

        {/* Hero gradient header */}
        <div className="relative px-5 pt-6 pb-5" style={{ background: "linear-gradient(160deg, #e65100 0%, #FF8F00 40%, #FBC02D 100%)" }}>
          <div className="absolute inset-0 opacity-10" style={{ backgroundImage: "radial-gradient(circle at 80% 20%, #fff 0%, transparent 60%)" }} />
          <p className="text-black/50 text-[11px] font-bold uppercase tracking-widest mb-1">{periodLabel} Commission</p>
          <p className="text-black text-[36px] font-black tracking-tight leading-none mb-4">
            ₱{stats.totalProfit.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Cash-In",  value: stats.grossCashin,  color: "text-brown-900" },
              { label: "Cash-Out", value: stats.grossCashout, color: "text-brown-900" },
              { label: "Load",     value: stats.grossLoad,    color: "text-brown-900" },
            ].map(s => (
              <div key={s.label} className="bg-black/10 rounded-2xl px-3 py-2.5 text-center backdrop-blur-sm">
                <p className="text-[13px] font-black text-black/80">₱{s.value.toLocaleString("en-PH", { minimumFractionDigits: 0 })}</p>
                <p className="text-black/50 text-[10px] font-semibold mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
          {canUseELoad && (
            <div className="mt-3 bg-black/10 rounded-2xl px-4 py-2.5 flex items-center justify-between backdrop-blur-sm">
              <div className="flex items-center gap-2">
                <Zap className="h-3.5 w-3.5 text-black/50" />
                <p className="text-black/50 text-[11px] font-bold uppercase tracking-widest">E-Load Wallet Balance</p>
              </div>
              {gbitsBalanceLoading ? (
                <div className="h-4 w-20 bg-black/10 rounded animate-pulse" />
              ) : gbitsBalance != null ? (
                <p className="text-black/80 font-black text-[15px]">₱{gbitsBalance.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</p>
              ) : (
                <p className="text-black/40 text-[12px]">Unavailable</p>
              )}
            </div>
          )}
        </div>

        {/* Service buttons — circle style */}
        <div className="mx-4 mt-4 mb-4 grid grid-cols-4 gap-3">
          {/* Cash In/Out */}
          <button onClick={() => setActiveSheet("cashin")} className="flex flex-col items-center gap-2 active:scale-95 transition-transform">
            <div className="w-14 h-14 rounded-full bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/30">
              <ArrowDownToLine className="h-6 w-6 text-white" />
            </div>
            <span className="text-[11px] font-bold text-foreground text-center leading-tight">Cash In/Out</span>
          </button>

                    {/* Send — temporarily disabled */}
          <div className="flex flex-col items-center gap-2 opacity-30 cursor-not-allowed">
            <div className="w-14 h-14 rounded-full bg-rose-400 flex items-center justify-center">
              <Send className="h-6 w-6 text-white" />
            </div>
            <span className="text-[11px] font-bold text-foreground text-center leading-tight">Send</span>
          </div>

          {/* E-Load */}
          {canUseELoad ? (
            <button onClick={() => router.push("/ewallet/load")} className="flex flex-col items-center gap-2 active:scale-95 transition-transform">
              <div className="w-14 h-14 rounded-full bg-violet-600 flex items-center justify-center shadow-lg shadow-violet-500/30 relative">
                <Zap className="h-6 w-6 text-white" />
                <span className="absolute -top-1 -right-1 bg-green-500 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full">LIVE</span>
              </div>
              <span className="text-[11px] font-bold text-foreground text-center leading-tight">E-Load</span>
            </button>
          ) : needsUpgradeForELoad ? (
            <button onClick={() => setShowUpgradeSheet(true)} className="flex flex-col items-center gap-2 active:scale-95 transition-transform">
              <div className="w-14 h-14 rounded-full bg-yellow-500 flex items-center justify-center shadow-lg shadow-yellow-500/30 relative">
                <Zap className="h-6 w-6 text-white" />
                <span className="absolute -top-1 -right-1 bg-yellow-700 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full">GOLD</span>
              </div>
              <span className="text-[11px] font-bold text-yellow-700 text-center leading-tight">E-Load</span>
            </button>
          ) : (
            <div className="flex flex-col items-center gap-2 opacity-30">
              <div className="w-14 h-14 rounded-full bg-violet-400 flex items-center justify-center">
                <Zap className="h-6 w-6 text-white" />
              </div>
              <span className="text-[11px] font-bold text-foreground text-center leading-tight">E-Load</span>
            </div>
          )}

          {/* History shortcut */}
          <button onClick={() => {}} className="flex flex-col items-center gap-2 active:scale-95 transition-transform">
            <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center shadow-sm">
              <History className="h-6 w-6 text-slate-500" />
            </div>
            <span className="text-[11px] font-bold text-foreground text-center leading-tight">History</span>
          </button>
        </div>

        {/* Period selector — pill tabs style */}
        <div className="px-4 mb-3">
          <div className="flex gap-2 bg-white rounded-2xl p-1.5 shadow-sm border border-border/20">
            {(["today", "week", "month", "all"] as Period[]).map(p => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`flex-1 py-2 rounded-xl text-[12px] font-bold transition-all ${
                  period === p
                    ? "bg-blue-600 text-white shadow-md"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {p === "today" ? "Today" : p === "week" ? "Week" : p === "month" ? "Month" : "All"}
              </button>
            ))}
          </div>
        </div>

        {/* Transaction history */}
        <div className="px-4 pb-28">
          <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-2">{historyTitle}</p>
          <div className="bg-white rounded-2xl shadow-sm border border-border/20 overflow-hidden">
            <div className="px-3">
              <TransactionHistory
                transactions={transactions}
                cashinTransactions={cashinTransactions}
                isLoading={isLoading}
                onRefresh={() => loadData()}
                hasMore={hasMore}
                onLoadMore={handleLoadMore}
                isLoadingMore={isLoadingMore}
                emptyHint={period === "today" ? "No transactions today" : `No transactions for ${periodLabel.toLowerCase()}`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ── DESKTOP ── */}
      <div className="hidden md:block space-y-5">

        {/* Hero banner */}
        <div className="rounded-3xl px-8 py-6 flex items-center justify-between" style={{ background: "linear-gradient(135deg, #e65100 0%, #FF8F00 50%, #FBC02D 100%)" }}>
          <div>
            <p className="text-black/50 text-xs font-bold uppercase tracking-widest mb-1">{periodLabel} Commission Earned</p>
            <p className="text-black text-4xl font-black tracking-tight">₱{stats.totalProfit.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</p>
            {period !== "today" && (
              <p className="text-black/50 text-sm mt-1">Today: <span className="text-black/80 font-bold">₱{stats.todayProfit.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</span></p>
            )}
          </div>
          <div className="flex items-center gap-3">
            {PeriodSelect}
            <Button onClick={() => setShowSettings(true)} variant="outline" size="sm"
              className="h-9 gap-1.5 bg-black/10 border-black/20 text-black/80 hover:bg-black/20">
              <Settings className="h-4 w-4" /><span>Settings</span>
            </Button>
          </div>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "Cash-In Volume",  value: stats.grossCashin,  color: "text-blue-600",   border: "border-blue-100",   Icon: ArrowDownToLine },
            { label: "Cash-Out Volume", value: stats.grossCashout, color: "text-orange-600", border: "border-orange-100", Icon: ArrowUpFromLine },
            { label: "Load Volume",     value: stats.grossLoad,    color: "text-violet-600", border: "border-violet-100", Icon: Signal },
            { label: "Transactions",    value: stats.totalTransactions, color: "text-slate-700", border: "border-slate-100", Icon: History, isCount: true },
          ].map(s => (
            <div key={s.label} className={`bg-white rounded-2xl border ${s.border} p-4 shadow-sm`}>
              <div className="flex items-center gap-2 mb-2">
                <s.Icon className={`h-4 w-4 ${s.color}`} />
                <p className="text-xs font-semibold text-muted-foreground">{s.label}</p>
              </div>
              <p className={`text-xl font-black ${s.color}`}>
                {(s as any).isCount ? s.value : `₱${(s.value as number).toLocaleString("en-PH", { minimumFractionDigits: 2 })}`}
              </p>
            </div>
          ))}
        </div>

        {/* Quick actions */}
        <div className="flex items-center gap-3">
          <button onClick={() => setActiveSheet("cashin")}
            className="flex items-center gap-2 px-5 h-11 rounded-2xl bg-blue-600 text-white font-bold text-sm shadow-lg shadow-blue-500/25 hover:bg-blue-700 transition-colors">
            <ArrowDownToLine className="h-4 w-4" />Cash-In / Out
          </button>
          {/* Send Funds — temporarily disabled */}
          {canUseELoad ? (
            <button onClick={() => router.push("/ewallet/load")}
              className="flex items-center gap-2 px-5 h-11 rounded-2xl bg-violet-600 text-white font-bold text-sm shadow-lg shadow-violet-500/25 hover:bg-violet-700 transition-colors">
              <Zap className="h-4 w-4" />E-Load
            </button>
          ) : needsUpgradeForELoad ? (
            <button onClick={() => setShowUpgradeSheet(true)}
              className="flex items-center gap-2 px-5 h-11 rounded-2xl bg-yellow-500 text-white font-bold text-sm shadow-lg shadow-yellow-500/25 hover:bg-yellow-600 transition-colors">
              <Zap className="h-4 w-4" />E-Load <span className="text-[10px] font-black bg-yellow-700/40 px-1.5 py-0.5 rounded-full">⚡ Gold</span>
            </button>
          ) : null}
          {canUseELoad && gbitsBalance != null && (
            <span className="text-sm text-muted-foreground">Wallet: <span className="font-bold text-violet-600">₱{gbitsBalance.toFixed(2)}</span></span>
          )}
          {canUseHitpay && (
            <button onClick={fetchHitpayBalance} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-rose-600 transition-colors ml-auto">
              <RefreshCw className={`h-3.5 w-3.5 ${hitpayBalanceLoading ? "animate-spin" : ""}`} />
              Xendit: {hitpayBalanceError ? "N/A" : hitpayBalance != null ? `₱${hitpayBalance.toFixed(2)}` : "..."}
            </button>
          )}
        </div>

        {/* Form + history */}
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="lg:col-span-1">
            <div className="bg-white rounded-3xl border border-border/40 shadow-sm p-5">
              <p className="text-sm font-black text-foreground mb-4 flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-blue-600" />New Transaction
              </p>
              {commissionSettings ? (
                <TransactionForm commissionSettings={commissionSettings} onSuccess={onTxSuccess} />
              ) : (
                <div className="py-8 text-center text-sm text-muted-foreground">Loading settings...</div>
              )}
            </div>
          </div>
          <div className="lg:col-span-2">
            <div className="bg-white rounded-3xl border border-border/40 shadow-sm p-5">
              <p className="text-sm font-black text-foreground mb-1">{historyTitle}</p>
              <div className="max-h-[600px] overflow-y-auto">
                <TransactionHistory
                  transactions={transactions}
                  cashinTransactions={cashinTransactions}
                  isLoading={isLoading}
                  onRefresh={() => loadData()}
                  hasMore={hasMore}
                  onLoadMore={handleLoadMore}
                  isLoadingMore={isLoadingMore}
                  emptyHint={period === "today" ? "No transactions today" : `No transactions for ${periodLabel.toLowerCase()}`}
                />
              </div>
            </div>
          </div>
        </div>

        {commissionSettings && (
          <CommissionSettingsDialog
            settings={commissionSettings}
            open={showSettings}
            onOpenChange={setShowSettings}
            onSuccess={() => loadData()}
          />
        )}
      </div>

      {/* ── Bottom Sheets ──────────────────────────────────────────────────── */}
      <BottomSheet
        open={activeSheet === "cashin" || activeSheet === "cashout"}
        onClose={() => setActiveSheet("none")}
        title={activeSheet === "cashin" ? "Cash-In" : "Cash-Out"}
        description={activeSheet === "cashin" ? "Record a GCash or Maya cash-in" : "Record a GCash or Maya cash-out"}
      >
        <div className="pb-24">
          {commissionSettings ? (
            <TransactionForm
              commissionSettings={commissionSettings}
              onSuccess={onTxSuccess}
              defaultTab={activeSheet === "cashout" ? "cashout" : "cashin"}
            />
          ) : (
            <div className="py-8 text-center text-sm text-muted-foreground">Loading settings...</div>
          )}
        </div>
      </BottomSheet>

      {/* Upgrade Sheet */}
      <BottomSheet open={showUpgradeSheet} onClose={() => setShowUpgradeSheet(false)} title="Gold Plan Required" description="E-Load is a Gold plan feature">
        <div className="space-y-4 pb-6">
          <div className="rounded-2xl bg-yellow-50 border border-yellow-200 px-4 py-4 text-center">
            <p className="text-3xl mb-2">⚡</p>
            <p className="text-[14px] font-black text-yellow-900">Upgrade to Gold to use E-Load</p>
            <p className="text-[12px] text-yellow-700 mt-1 leading-relaxed">
              Sell mobile loads, game pins, and cable top-ups. Each store gets its own E-Load wallet topped up via PayMongo.
            </p>
          </div>
          {["Mobile E-Load (Globe, Smart, TNT…)", "Game Pins (Roblox, Steam, ML…)", "Cable / TV top-ups (Cignal, Sky…)", "Per-store E-Load wallet & top-up"].map(f => (
            <div key={f} className="flex items-center gap-3">
              <div className="w-5 h-5 rounded-full bg-yellow-400 flex items-center justify-center shrink-0">
                <span className="text-yellow-900 text-[10px] font-black">✓</span>
              </div>
              <p className="text-[13px] text-foreground">{f}</p>
            </div>
          ))}
          <button onClick={() => router.push("/settings?upgrade=1")}
            className="w-full py-4 rounded-2xl bg-yellow-400 text-yellow-900 font-black text-base shadow-lg active:scale-[0.98] transition-all">
            ⚡ Upgrade to Gold
          </button>
        </div>
      </BottomSheet>

      {/* PayMongo Send Sheet */}
      <SendPayoutSheet
        open={activeSheet === "send"}
        onClose={() => setActiveSheet("none")}
        onSuccess={() => setActiveSheet("none")}
      />

      {commissionSettings && (
        <CommissionSettingsDialog
          settings={commissionSettings}
          open={showSettings}
          onOpenChange={setShowSettings}
          onSuccess={() => loadData()}
        />
      )}
    </MobileAppShell>
  )
}
