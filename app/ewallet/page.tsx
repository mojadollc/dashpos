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

const ELOAD_STORE_ID = "8807" // kept for reference, no longer used as gate

type Period = "today" | "week" | "month" | "all"
type ActiveSheet = "none" | "cashin" | "cashout" | "hitpay"

const HITPAY_CHANNELS = [
  { value: "gcash",     label: "GCash",      emoji: "📱" },
  { value: "paymaya",   label: "Maya",       emoji: "💳" },
  { value: "shopeepay", label: "ShopeePay",  emoji: "🛍️" },
  { value: "grabpay",   label: "GrabPay",    emoji: "🚗" },
  { value: "bpi",       label: "BPI",        emoji: "🏦" },
  { value: "unionbank", label: "UnionBank",  emoji: "🏦" },
  { value: "bdo",       label: "BDO",        emoji: "🏦" },
  { value: "metrobank", label: "Metrobank",  emoji: "🏦" },
  { value: "chinabank", label: "China Bank", emoji: "🏦" },
  { value: "rcbc",      label: "RCBC",       emoji: "🏦" },
  { value: "landbank",  label: "Landbank",   emoji: "🏦" },
  { value: "pnb",       label: "PNB",        emoji: "🏦" },
  { value: "instapay",  label: "InstaPay",   emoji: "⚡" },
  { value: "pesonet",   label: "PESONet",    emoji: "⚡" },
]

// ── Send Payout Sheet (isolated so typing never re-renders parent) ──────────
const DEFAULT_PAYOUT_CHANNELS = [
  { id: "gcash",     label: "GCash",      type: "wallet", logo: "/wallets/gcash.svg",     color: "#007DFF" },
  { id: "paymaya",   label: "Maya",       type: "wallet", logo: "/wallets/maya.svg",      color: "#00A651" },
  { id: "shopeepay", label: "ShopeePay",  type: "wallet", logo: "/wallets/shopeepay.svg", color: "#EE4D2D" },
  { id: "bpi",       label: "BPI",        type: "bank",   logo: "/wallets/bpi.svg",       color: "#C8102E" },
  { id: "unionbank", label: "UnionBank",  type: "bank",   logo: "/wallets/unionbank.svg", color: "#003087" },
  { id: "chinabank", label: "China Bank", type: "bank",   logo: "/wallets/chinabank.svg", color: "#C8102E" },
  { id: "rcbc",      label: "RCBC",       type: "bank",   logo: "/wallets/rcbc.svg",       color: "#003087" },
  { id: "bdo",       label: "BDO",        type: "bank",   logo: null,                      color: "#003087" },
  { id: "metrobank", label: "Metrobank",  type: "bank",   logo: null,                      color: "#003087" },
  { id: "landbank",  label: "Landbank",   type: "bank",   logo: null,                      color: "#006400" },
  { id: "pnb",       label: "PNB",        type: "bank",   logo: null,                      color: "#003087" },
]

const SendPayoutSheet = memo(function SendPayoutSheet({
  open, onClose, onPayoutSuccess,
}: { open: boolean; onClose: () => void; onPayoutSuccess: () => void }) {
  const [channel, setChannel] = useState("gcash")
  const [account, setAccount] = useState("")
  const [name, setName] = useState("")
  const [amount, setAmount] = useState("")
  const [purpose, setPurpose] = useState("")
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [channels, setChannels] = useState(DEFAULT_PAYOUT_CHANNELS)

  useEffect(() => {
    fetch("/api/hitpay/channels")
      .then(r => r.json())
      .then(d => { if (d.channels?.length) setChannels(d.channels) })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!open) { setAccount(""); setName(""); setAmount(""); setPurpose(""); setResult(null) }
  }, [open])

  const selectedType = channels.find(c => c.id === channel)?.type ?? "wallet"

  const handleSend = async () => {
    if (!channel || !account || !amount) return
    setLoading(true)
    setResult(null)
    try {
      const res = await fetch("/api/hitpay/payout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, accountNumber: account, accountName: name, amount: parseFloat(amount), purpose: purpose || "Cash-in payout" }),
      })
      const data = await res.json()
      if (res.ok) {
        setResult({ ok: true, msg: "Payout sent successfully!" })
        setAccount(""); setName(""); setAmount(""); setPurpose("")
        onPayoutSuccess()
      } else {
        setResult({ ok: false, msg: data.error ?? data.raw ?? "Payout failed" })
      }
    } catch {
      setResult({ ok: false, msg: "Network error. Please try again." })
    } finally {
      setLoading(false)
    }
  }

  return (
    <BottomSheet open={open} onClose={onClose} title="Send to Any e-wallets" description="Select a channel and fill in the details">
      <div className="space-y-5 pt-2">
        <div>
          <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-2">Select Channel</p>
          <div className="grid grid-cols-4 gap-2">
            {channels.map(ch => (
              <button key={ch.id} onPointerDown={() => setChannel(ch.id)}
                className={`flex flex-col items-center justify-center gap-1.5 py-3 px-1 rounded-2xl border-2 transition-colors ${
                  channel === ch.id ? "border-rose-500 bg-rose-50 shadow-md" : "border-transparent bg-muted/40"
                }`}>
                {ch.logo ? (
                  <img src={ch.logo} alt={ch.label} className="w-8 h-8 rounded-xl object-contain"
                    onError={e => { (e.target as HTMLImageElement).style.display = "none" }} />
                ) : (
                  <div className="w-8 h-8 rounded-xl flex items-center justify-center text-white text-[11px] font-black" style={{ background: ch.color }}>
                    {ch.label.slice(0, 2)}
                  </div>
                )}
                <span className={`text-[10px] font-semibold text-center leading-tight ${
                  channel === ch.id ? "text-rose-600" : "text-foreground"
                }`}>{ch.label}</span>
              </button>
            ))}
          </div>
        </div>

        {selectedType === "bank" && (
          <div>
            <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-2">Payment Rail</p>
            <div className="grid grid-cols-2 gap-2">
              {["instapay", "pesonet"].map(rail => (
                <button key={rail} onPointerDown={() => setPurpose(rail)}
                  className={`py-3 rounded-2xl border-2 text-[13px] font-bold transition-colors ${
                    purpose === rail ? "border-rose-500 bg-rose-50 text-rose-600" : "border-transparent bg-muted/40 text-foreground"
                  }`}>
                  {rail === "instapay" ? "⚡ InstaPay" : "🏦 PESONet"}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="text-[12px] font-bold text-foreground mb-1.5 block">
            {selectedType === "wallet" ? "📱 Mobile Number" : "🏦 Account Number"}
          </label>
          <input
            type={selectedType === "wallet" ? "tel" : "text"}
            inputMode="numeric"
            value={account}
            onChange={e => setAccount(e.target.value)}
            placeholder={selectedType === "wallet" ? "09XXXXXXXXX" : "Enter account number"}
            maxLength={selectedType === "wallet" ? 11 : undefined}
            className="w-full h-12 rounded-2xl border border-border bg-muted/30 px-4 text-[15px] font-medium focus:outline-none focus:ring-2 focus:ring-rose-400 focus:bg-white"
          />
          {selectedType === "wallet" && account.length > 0 && account.length < 11 && (
            <p className="text-[11px] text-muted-foreground mt-1 ml-1">{account.length}/11 digits</p>
          )}
        </div>

        <div>
          <label className="text-[12px] font-bold text-foreground mb-1.5 block">
            {selectedType === "wallet" ? "👤 Account Name (optional)" : "👤 Account Name"}
          </label>
          <input type="text" value={name} onChange={e => setName(e.target.value)}
            placeholder={selectedType === "wallet" ? "Customer name" : "Full name on account"}
            className="w-full h-12 rounded-2xl border border-border bg-muted/30 px-4 text-[15px] font-medium focus:outline-none focus:ring-2 focus:ring-rose-400 focus:bg-white" />
        </div>

        <div>
          <label className="text-[12px] font-bold text-foreground mb-1.5 block">Amount</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[18px] font-black text-muted-foreground">₱</span>
            <input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" min="1"
              className="w-full h-14 rounded-2xl border border-border bg-muted/30 pl-9 pr-4 text-[22px] font-black focus:outline-none focus:ring-2 focus:ring-rose-400 focus:bg-white" />
          </div>
        </div>

        {result && (
          <div className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 text-[13px] font-semibold ${
            result.ok ? "bg-green-50 border border-green-200 text-green-700" : "bg-red-50 border border-red-200 text-red-700"
          }`}>
            <span className="text-xl">{result.ok ? "✅" : "❌"}</span>
            {result.msg}
          </div>
        )}

        <button
          onClick={handleSend}
          disabled={loading || !account || !amount || !channel || (selectedType === "wallet" && account.length !== 11) || (selectedType === "bank" && !name)}
          className="w-full h-14 rounded-2xl bg-rose-500 text-white font-black text-[16px] flex items-center justify-center gap-2 disabled:opacity-40 shadow-lg shadow-rose-500/30">
          {loading ? <span className="animate-pulse">Sending...</span> : <><Send className="h-5 w-5" /> Send ₱{amount || "0"}</>}
        </button>
        <div className="h-4" />
      </div>
    </BottomSheet>
  )
})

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
  const [gbitsBalance, setGbitsBalance] = useState<number | null>(null)
  const [gbitsBalanceError, setGbitsBalanceError] = useState(false)
  const [gbitsBalanceLoading, setGbitsBalanceLoading] = useState(false)
  const [hitpayBalance, setHitpayBalance] = useState<number | null>(null)
  const [hitpayBalanceLoading, setHitpayBalanceLoading] = useState(false)
  const [hitpayBalanceError, setHitpayBalanceError] = useState(false)
  const allLimitRef = useRef(50)

  // E-Load and HitPay Payout exclusive to store 8807
  const storeId = getStoreId()
  const canUseELoad = storeId === "8807"
  const canUseHitpay = storeId === "8807"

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
    // Read cached balance from localStorage immediately (no flicker)
    const saved = localStorage.getItem("gbits_balance")
    if (saved != null) setGbitsBalance(parseFloat(saved))

    // Fetch from DB — synced across all devices
    const storeId = getStoreId()
    if (storeId) {
      setGbitsBalanceLoading(true)
      fetch(`/api/eload?storeId=${storeId}&action=balance`)
        .then(r => r.json())
        .then(data => {
          if (data.balance != null) {
            setGbitsBalance(data.balance)
            setGbitsBalanceError(false)
            localStorage.setItem("gbits_balance", String(data.balance))
          }
        })
        .catch(() => {})
        .finally(() => setGbitsBalanceLoading(false))
    }

    // Listen for updates dispatched by the E-Load page after each successful buy
    const onStorage = (e: StorageEvent) => {
      if (e.key === "gbits_balance" && e.newValue != null) {
        setGbitsBalance(parseFloat(e.newValue))
        setGbitsBalanceError(false)
      }
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [])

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
        <div className="relative px-5 pt-6 pb-8" style={{ background: "linear-gradient(160deg, #0d47a1 0%, #1565c0 40%, #1976d2 100%)" }}>
          <div className="absolute inset-0 opacity-10" style={{ backgroundImage: "radial-gradient(circle at 80% 20%, #fff 0%, transparent 60%)" }} />
          <p className="text-white/60 text-[11px] font-bold uppercase tracking-widest mb-1">{periodLabel} Commission</p>
          <p className="text-white text-[36px] font-black tracking-tight leading-none mb-4">
            ₱{stats.totalProfit.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Cash-In",  value: stats.grossCashin,  color: "text-blue-200" },
              { label: "Cash-Out", value: stats.grossCashout, color: "text-orange-200" },
              { label: "Load",     value: stats.grossLoad,    color: "text-violet-200" },
            ].map(s => (
              <div key={s.label} className="bg-white/10 rounded-2xl px-3 py-2.5 text-center backdrop-blur-sm">
                <p className={`text-[13px] font-black ${s.color}`}>₱{s.value.toLocaleString("en-PH", { minimumFractionDigits: 0 })}</p>
                <p className="text-white/50 text-[10px] font-semibold mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
          {canUseELoad && (
            <div className="mt-3 bg-white/10 rounded-2xl px-4 py-2.5 flex items-center justify-between backdrop-blur-sm">
              <div className="flex items-center gap-2">
                <Zap className="h-3.5 w-3.5 text-violet-300" />
                <p className="text-white/60 text-[11px] font-bold uppercase tracking-widest">GBits E-Load Balance</p>
              </div>
              {gbitsBalanceLoading ? (
                <div className="h-4 w-20 bg-white/20 rounded animate-pulse" />
              ) : gbitsBalance != null ? (
                <p className="text-white font-black text-[15px]">₱{gbitsBalance.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</p>
              ) : (
                <p className="text-white/40 text-[12px]">Unavailable</p>
              )}
            </div>
          )}
        </div>

        {/* Service cards */}
        <div className="mx-4 -mt-5 mb-4 grid grid-cols-2 gap-3">
          {/* Cash In/Out */}
          <button
            onClick={() => setActiveSheet("cashin")}
            className="relative overflow-hidden rounded-3xl p-4 text-left active:scale-[0.97] transition-transform shadow-lg"
            style={{ background: "linear-gradient(135deg, #1565c0 0%, #1976d2 100%)", boxShadow: "0 8px 24px rgba(21,101,192,0.35)" }}
          >
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center mb-3">
              <ArrowDownToLine className="h-5 w-5 text-white" />
            </div>
            <p className="text-white font-black text-[15px] leading-tight">Cash In / Out</p>
            <p className="text-white/60 text-[11px] font-medium mt-0.5">GCash · Maya</p>
            <div className="absolute -right-3 -bottom-3 w-16 h-16 rounded-full bg-white/10" />
          </button>

          {/* Send — Coming Soon */}
          <div
            className="relative overflow-hidden rounded-3xl p-4 text-left opacity-60"
            style={{ background: "linear-gradient(135deg, #64748b 0%, #94a3b8 100%)", boxShadow: "0 8px 24px rgba(100,116,139,0.20)" }}
          >
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center mb-3">
              <Send className="h-5 w-5 text-white" />
            </div>
            <p className="text-white font-black text-[15px] leading-tight">Send Payout</p>
            <p className="text-white/60 text-[11px] font-medium mt-0.5">Xendit · Banks</p>
            <span className="absolute top-3 right-3 bg-rose-500 text-white text-[9px] font-black px-2 py-0.5 rounded-full">SOON</span>
            <div className="absolute -right-3 -bottom-3 w-16 h-16 rounded-full bg-white/10" />
          </div>

          {/* E-Load */}
          {canUseELoad ? (
            <button
              onClick={() => router.push("/ewallet/load")}
              className="relative overflow-hidden rounded-3xl p-4 text-left active:scale-[0.97] transition-transform shadow-lg"
              style={{ background: "linear-gradient(135deg, #5b21b6 0%, #7c3aed 100%)", boxShadow: "0 8px 24px rgba(91,33,182,0.35)" }}
            >
              <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center mb-3">
                <Zap className="h-5 w-5 text-white" />
              </div>
              <p className="text-white font-black text-[15px] leading-tight">E-Load</p>
              <p className="text-white/60 text-[11px] font-medium mt-0.5">
                {gbitsBalance != null ? `₱${gbitsBalance.toLocaleString("en-PH", { minimumFractionDigits: 2 })} bal.` : "All Networks"}
              </p>
              <div className="absolute top-2.5 right-2.5 bg-white/25 rounded-full px-1.5 py-0.5 text-[9px] font-black text-white tracking-wide">LIVE</div>
              <div className="absolute -right-3 -bottom-3 w-16 h-16 rounded-full bg-white/10" />
            </button>
          ) : (
            <div
              className="relative overflow-hidden rounded-3xl p-4 opacity-40"
              style={{ background: "linear-gradient(135deg, #5b21b6 0%, #7c3aed 100%)" }}
            >
              <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center mb-3">
                <Zap className="h-5 w-5 text-white" />
              </div>
              <p className="text-white font-black text-[15px]">E-Load</p>
              <p className="text-white/60 text-[11px] mt-0.5">Not available</p>
            </div>
          )}

          {/* Settings */}
          <button
            onClick={() => setShowSettings(true)}
            className="relative overflow-hidden rounded-3xl p-4 text-left active:scale-[0.97] transition-transform bg-white shadow-sm border border-border/20"
          >
            <div className="w-10 h-10 rounded-2xl bg-slate-100 flex items-center justify-center mb-3">
              <Settings className="h-5 w-5 text-slate-500" />
            </div>
            <p className="text-foreground font-black text-[15px] leading-tight">Settings</p>
            <p className="text-muted-foreground text-[11px] font-medium mt-0.5">Commission rates</p>
            <div className="absolute -right-3 -bottom-3 w-16 h-16 rounded-full bg-slate-50" />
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
        <div className="rounded-3xl px-8 py-6 flex items-center justify-between" style={{ background: "linear-gradient(135deg, #0d47a1 0%, #1565c0 50%, #1976d2 100%)" }}>
          <div>
            <p className="text-white/60 text-xs font-bold uppercase tracking-widest mb-1">{periodLabel} Commission Earned</p>
            <p className="text-white text-4xl font-black tracking-tight">₱{stats.totalProfit.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</p>
            {period !== "today" && (
              <p className="text-white/60 text-sm mt-1">Today: <span className="text-white font-bold">₱{stats.todayProfit.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</span></p>
            )}
          </div>
          <div className="flex items-center gap-3">
            {PeriodSelect}
            <Button onClick={() => setShowSettings(true)} variant="outline" size="sm"
              className="h-9 gap-1.5 bg-white/10 border-white/20 text-white hover:bg-white/20">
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
          <div className="flex items-center gap-2 px-5 h-11 rounded-2xl bg-slate-200 text-slate-400 font-bold text-sm cursor-not-allowed select-none">
            <Send className="h-4 w-4" />Send Payout
            <span className="text-[10px] font-bold text-rose-400 ml-1">Coming Soon</span>
          </div>
          {canUseELoad && (
            <button onClick={() => router.push("/ewallet/load")}
              className="flex items-center gap-2 px-5 h-11 rounded-2xl bg-violet-600 text-white font-bold text-sm shadow-lg shadow-violet-500/25 hover:bg-violet-700 transition-colors">
              <Zap className="h-4 w-4" />E-Load
            </button>
          )}
          {canUseELoad && gbitsBalance != null && (
            <span className="text-sm text-muted-foreground">GBits: <span className="font-bold text-violet-600">₱{gbitsBalance.toFixed(2)}</span></span>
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

      {/* HitPay Send Payout Sheet */}
      <SendPayoutSheet
        open={activeSheet === "hitpay"}
        onClose={() => setActiveSheet("none")}
        onPayoutSuccess={fetchHitpayBalance}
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
