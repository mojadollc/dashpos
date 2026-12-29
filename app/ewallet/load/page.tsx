"use client"

import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import {
  ChevronLeft, ChevronRight, CheckCircle, XCircle, AlertTriangle,
  Loader2, Delete, RotateCcw, RefreshCw, Lock, Zap,
} from "lucide-react"
import type { CommissionSettings } from "@/lib/types"
import { getStoreId } from "@/lib/store-id"
import { useSubscription } from "@/hooks/use-subscription"

type Step = "browse" | "phone" | "confirm" | "processing" | "success" | "failed"

interface Product {
  promoId: number
  name: string
  network: string
  service: string
  category: string
  amount: number
  description: string
  validity: string
  addressType: string
  addressMin: number
  addressMax: number
}

const NETWORK_COLORS: Record<string, string> = {
  // Mobile networks
  SMART: "#00B900", GLOBE: "#007DFE", TNT: "#F59E0B", DITO: "#06B6D4",
  TM: "#6366F1", GOMO: "#14B8A6", SUN: "#F97316", "GOMO PH": "#14B8A6",
  // Game pins
  "GAME CLUB": "#8B5CF6", "RAZER GOLD": "#84CC16",
  "ROBLOX": "#E11D48", "RIOT": "#D4163C", "STEAM": "#1B2838",
  "GARENA": "#F97316", "GENSHIN": "#6366F1", "MOBILE LEGENDS": "#F59E0B", "MLBB": "#F59E0B",
  // Cable / TV
  CIGNAL: "#0EA5E9", "CIGNAL TV": "#0EA5E9", SKY: "#0284C7", "SKY CABLE": "#0284C7",
  VIVA: "#E11D48", VIVAMAX: "#E11D48", "VIVA ONE": "#E11D48", "VIVA GAMES": "#E11D48",
  SATELLITE: "#64748B", SATLIT: "#64748B", VIU: "#7C3AED", GSAT: "#0F766E", "G-SAT": "#0F766E",
}

const NETWORK_LOGOS: Record<string, string> = {
  SMART: "/networks/smart.png",
  GLOBE: "/networks/globe.png",
  TNT: "/networks/tnt.png",
  DITO: "/networks/Dito.png",
  TM: "/networks/tm.png",
  GOMO: "/networks/gomo.png",
  SUN: "/networks/sun.png",
  "GAME CLUB": "/networks/gameclub.png",
  CIGNAL: "/networks/Cignal.png",
}

// Known network categories for grouping
const MOBILE_NETWORKS = ["GLOBE", "TM", "SMART", "TNT", "DITO", "GOMO", "GOMO PH", "SUN"]
const GAME_NETWORKS = ["GAME CLUB", "RAZER GOLD", "ROBLOX", "RIOT", "STEAM", "GARENA", "GENSHIN", "MOBILE LEGENDS", "MLBB", "CODM", "CALL OF DUTY"]
const CABLE_NETWORKS = ["CIGNAL", "CIGNAL TV", "SKY", "SKY CABLE", "VIVA", "VIVAMAX", "VIVA ONE", "VIVA GAMES", "SATELLITE", "SATLIT", "VIU", "GSAT", "G-SAT"]


// Read sessionStorage synchronously so first render is instant on revisit
function readSkuCache(storeId: string): { products: Product[]; networks: string[] } | null {
  if (typeof window === "undefined") return null
  try {
    const raw = sessionStorage.getItem(`eload_skus_${storeId}`)
    if (!raw) return null
    const { products: prods, at } = JSON.parse(raw)
    if (!prods?.length || Date.now() - at > 10 * 60 * 1000) return null
    const nets = [...new Set(prods.map((p: Product) => p.network))] as string[]
    return { products: prods, networks: nets }
  } catch {
    return null
  }
}

export default function ELoadPage() {
  const router = useRouter()
  const { features, loading: subLoading } = useSubscription()
  const storeId = getStoreId()
  const isAdminStore = storeId === "8807"
  const canUseELoad = isAdminStore || features.ewallet === true

  const [step, setStep] = useState<Step>("browse")
  const [products, setProducts] = useState<Product[]>([])
  const [networks, setNetworks] = useState<string[]>([])
  const [selectedNetwork, setSelectedNetwork] = useState<string>("")
  const [selectedType, setSelectedType] = useState<string>("mobile")
  const [filter, setFilter] = useState("all")
  const [search, setSearch] = useState("")
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [phone, setPhone] = useState("")
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [txnId, setTxnId] = useState("")
  const [error, setError] = useState("")
  const [commSettings, setCommSettings] = useState<CommissionSettings | null>(null)
  const [walletBalance, setWalletBalance] = useState<number | null>(null)
  const [gbitsApiBalance, setGbitsApiBalance] = useState<number | null>(null)
  const [topupLoading, setTopupLoading] = useState(false)
  const [topupAmount, setTopupAmount] = useState("500")
  const [showTopup, setShowTopup] = useState(false)
  const [pressedKey, setPressedKey] = useState<string | null>(null)
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const storeName = useRef("")  // populated in useEffect to avoid SSR mismatch

  const loadSkus = async (forceRefresh = false) => {
    const sid = getStoreId()
    const cacheKey = `eload_skus_${sid}`

    // If cache already seeded state (loading=false) and not forced, just do silent background refresh
    if (!forceRefresh && !loading) {
      fetch(`/api/eload?storeId=${sid}`)
        .then(r => r.json())
        .then(data => {
          const fresh: Product[] = data.products || []
          if (fresh.length) {
            setProducts(fresh)
            const freshNets = [...new Set(fresh.map(p => p.network))] as string[]
            setNetworks(freshNets)
            try { sessionStorage.setItem(cacheKey, JSON.stringify({ products: fresh, at: Date.now() })) } catch {}
          }
        })
        .catch(() => {})
      return
    }

    setLoading(true)
    setError("")
    const url = `/api/eload?storeId=${sid}${forceRefresh ? "&action=refresh-skus" : ""}`
    try {
      const r = await fetch(url)
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const ct = r.headers.get("content-type") || ""
      if (!ct.includes("application/json")) throw new Error("API not deployed yet")
      const data = await r.json()
      const prods: Product[] = data.products || []
      setProducts(prods)
      const nets = [...new Set(prods.map(p => p.network))] as string[]
      setNetworks(nets)
      const mobile = nets.filter(n => MOBILE_NETWORKS.some(m => n.toUpperCase().includes(m)))
      setSelectedType("mobile")
      setSelectedNetwork(mobile[0] || nets[0] || "")
      try { sessionStorage.setItem(cacheKey, JSON.stringify({ products: prods, at: Date.now() })) } catch {}
    } catch (err: any) {
      setError(err.message || "Failed to load products")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const sid = getStoreId()
    storeName.current = localStorage.getItem("storeName") || "Payroo POS"

    // Seed from sessionStorage cache immediately (avoids spinner on revisit)
    const cachedSkus = readSkuCache(sid)
    if (cachedSkus) {
      setProducts(cachedSkus.products)
      setNetworks(cachedSkus.networks)
      const mobile = cachedSkus.networks.filter(n => MOBILE_NETWORKS.some(m => n.toUpperCase().includes(m)))
      setSelectedNetwork(mobile[0] ?? cachedSkus.networks[0] ?? "")
      setLoading(false)
    }

    // If no cache, do full load; otherwise just background refresh
    loadSkus()

    if (isAdminStore) {
      // Show saved balance instantly from DB, then refresh live in background
      fetch(`/api/eload?action=saved-balance&storeId=${sid}`)
        .then(r => r.json())
        .then(data => { if (data.balance != null) setGbitsApiBalance(data.balance) })
        .catch(() => {})
      // Live refresh in background — updates DB and state when done
      fetch(`/api/eload?action=balance&storeId=${sid}`)
        .then(r => r.json())
        .then(data => { if (data.balance != null) setGbitsApiBalance(data.balance) })
        .catch(() => {})
    } else {
      fetch(`/api/eload-wallet?storeId=${sid}`)
        .then(r => r.json())
        .then(data => { setWalletBalance(data.balance ?? 0) })
        .catch(() => { setWalletBalance(0) })
    }

    fetch(`/api/commission-settings?storeId=${sid}`)
      .then(r => r.json())
      .then(({ data }) => { if (data) setCommSettings(data) })
      .catch(() => {})
  }, [])

  const refreshBalance = async () => {
    const sid = getStoreId()
    if (isAdminStore) {
      fetch(`/api/eload?action=balance&storeId=${sid}`)
        .then(r => r.json())
        .then(data => { if (data.balance != null) setGbitsApiBalance(data.balance) })
        .catch(() => {})
    } else {
      fetch(`/api/eload-wallet?storeId=${sid}`)
        .then(r => r.json())
        .then(data => { setWalletBalance(data.balance ?? 0) })
        .catch(() => {})
    }
  }

  const handleTopup = async () => {
    const amt = parseFloat(topupAmount)
    if (!amt || amt < 50) return
    setTopupLoading(true)
    try {
      const res = await fetch("/api/eload-wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId: getStoreId(), amount: amt }),
      })
      const data = await res.json()
      if (data.checkoutUrl) {
        setShowTopup(false)
        window.location.href = data.checkoutUrl
      } else {
        setError(data.error || "Failed to create payment link")
        setTopupLoading(false)
      }
    } catch {
      setError("Network error")
      setTopupLoading(false)
    }
  }

  useEffect(() => () => { if (pollRef.current) clearTimeout(pollRef.current) }, [])

  // Dynamically categorize networks from actual API response
  const mobileNets = networks.filter(n => MOBILE_NETWORKS.some(m => n.toUpperCase().includes(m)))
  const gameNets = networks.filter(n => GAME_NETWORKS.some(g => n.toUpperCase().includes(g)))
  const cableNets = networks.filter(n => CABLE_NETWORKS.some(c => n.toUpperCase().includes(c)))
  const otherNets = networks.filter(n => 
    !mobileNets.includes(n) && !gameNets.includes(n) && !cableNets.includes(n)
  )

  // Get networks for current type
  const getTypeNetworks = () => {
    if (selectedType === "mobile") return mobileNets
    if (selectedType === "games") return gameNets
    if (selectedType === "cable") return cableNets
    if (selectedType === "others") return otherNets
    return networks
  }
  const typeNetworks = getTypeNetworks()

  // Available types based on what's returned
  const availableTypes = [
    { id: "mobile", label: "Mobile E-Load", count: mobileNets.length },
    { id: "games", label: "Game Pins", count: gameNets.length },
    { id: "cable", label: "Cable / TV", count: cableNets.length },
    ...(otherNets.length > 0 ? [{ id: "others", label: "Others", count: otherNets.length }] : []),
  ].filter(t => t.count > 0)

  const filtered = products
    .filter(p => p.network === selectedNetwork)
    .filter(p => filter === "all" || p.category === filter)
    .filter(p => {
      if (!search.trim()) return true
      const q = search.toLowerCase()
      return p.name.toLowerCase().includes(q) || (p.description || "").toLowerCase().includes(q) || String(p.amount).includes(q)
    })
  const categories = [...new Set(products.filter(p => p.network === selectedNetwork).map(p => p.category).filter(Boolean))]

  const handleBuy = (p: Product) => {
    setSelectedProduct(p)
    setPhone("")
    setSearch("")
    setStep("phone")
  }

  const handleKeyPress = (key: string) => {
    setPressedKey(key)
    handlePhoneInput(key)
    setTimeout(() => setPressedKey(null), 150)
  }

  const handlePhoneInput = (val: string) => {
    if (val === "C") { setPhone(""); return }
    if (val === "⌫") { setPhone(n => n.slice(0, -1)); return }
    if (phone.length >= (selectedProduct?.addressMax || 11)) return
    setPhone(n => n + val)
  }

  const handleConfirm = async () => {
    if (!selectedProduct) return
    setStep("processing")
    setProcessing(true)
    try {
      const res = await fetch("/api/eload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promoId: selectedProduct.promoId, address: phone, amount: selectedProduct.amount, storeId: getStoreId() }),
      })
      const data = await res.json()

      if (data.status === "completed") {
        setTxnId(data.txnId || "")
        // Refresh per-store wallet balance after successful load
        refreshBalance()
        await recordEloadTransaction(data.txnId || "")
        setStep("success")
      } else if (data.status === "pending") {
        await pollStatus(data.gbitsRef || data.txnId)
      } else {
        setError(data.error || "Transaction failed.")
        setStep("failed")
      }
    } catch {
      setError("Network error. Please try again.")
      setStep("failed")
    } finally {
      setProcessing(false)
    }
  }

  const recordEloadTransaction = async (refId: string) => {
    if (!selectedProduct) return
    try {
      const storeId = getStoreId()
      const feeType = commSettings?.eloadFeeType || "flat"
      const feeValue = commSettings?.eloadFeeValue ?? 5
      const fee = feeType === "flat" ? feeValue : selectedProduct.amount * feeValue
      const rate = feeType === "percentage" ? feeValue : (selectedProduct.amount > 0 ? feeValue / selectedProduct.amount : 0)
      await fetch("/api/ewallet-transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId, type: "load", provider: "gcash",
          amount: selectedProduct.amount,
          commission: fee, commissionRate: rate, profit: fee,
          customerName: `${selectedProduct.network} · ${selectedProduct.name}`,
          customerNumber: phone, referenceNumber: refId, status: "completed",
        }),
      })
    } catch (e) {
      console.error("Failed to record e-load transaction:", e)
    }
  }

  const pollStatus = async (id: string) => {
    const start = Date.now()
    const TIMEOUT = 3 * 60 * 1000 // 3 minutes
    const storeId = getStoreId()
    while (Date.now() - start < TIMEOUT) {
      await new Promise(r => setTimeout(r, 4000))
      try {
        const res = await fetch(`/api/eload?action=status&txnId=${id}&storeId=${storeId}`)
        const data = await res.json()
        if (data.status === "completed") {
          refreshBalance()
          setTxnId(data.txnId || id)
          await recordEloadTransaction(data.txnId || id)
          setStep("success")
          return
        }
        if (data.status === "failed") { setError(data.error || "Transaction failed."); setStep("failed"); return }
      } catch {}
    }
    // Timeout — GBits already accepted the transaction, treat as sent
    setTxnId(id)
    await recordEloadTransaction(id)
    setStep("success")
  }

  const reset = () => {
    setStep("browse")
    setSelectedProduct(null)
    setPhone("")
    setTxnId("")
    setError("")
    setFilter("all")
    setSearch("")
  }

  const networkColor = selectedProduct ? (NETWORK_COLORS[selectedProduct.network] || "#6366F1") : "#6366F1"

  // ── UPGRADE GATE
  if (!subLoading && !canUseELoad) {
    return (
      <div className="min-h-screen flex flex-col" style={{ background: "linear-gradient(160deg, #4f46e5 0%, #6d28d9 60%, #7c3aed 100%)" }}>
        <div className="px-4 pt-4 pb-2 flex items-center">
          <button onClick={() => router.push("/ewallet")} className="flex items-center gap-1 text-sm font-bold text-white/80 active:text-white">
            <ChevronLeft className="h-5 w-5" /> Back
          </button>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center px-6 text-center space-y-6">
          <div className="relative">
            <div className="w-24 h-24 rounded-full bg-white/10 flex items-center justify-center">
              <Lock className="h-10 w-10 text-white/60" />
            </div>
            <div className="absolute -top-1 -right-1 w-8 h-8 rounded-full bg-yellow-400 flex items-center justify-center">
              <Zap className="h-4 w-4 text-yellow-900" />
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-white text-2xl font-black">Gold Plan Required</p>
            <p className="text-white/60 text-sm leading-relaxed">
              E-Load is available on the <span className="text-yellow-300 font-bold">Gold plan</span> and above.
              Upgrade your account to start selling mobile loads, game pins, and cable top-ups.
            </p>
          </div>
          <div className="w-full max-w-xs space-y-3">
            <button onClick={() => router.push("/settings?upgrade=1")}
              className="w-full py-4 rounded-2xl bg-yellow-400 text-yellow-900 font-black text-base shadow-lg active:scale-[0.98] transition-all">
              ⚡ Upgrade to Gold
            </button>
            <button onClick={() => router.push("/ewallet")}
              className="w-full py-3.5 rounded-2xl bg-white/10 text-white font-bold text-sm active:bg-white/20 transition-colors">
              Back to E-Wallet
            </button>
          </div>
          <div className="bg-white/10 rounded-2xl px-5 py-4 w-full max-w-xs text-left space-y-2">
            <p className="text-white/80 text-xs font-black uppercase tracking-widest mb-1">Gold Plan Includes</p>
            {["Mobile E-Load (Globe, Smart, TNT…)", "Game Pins (Roblox, Steam, ML…)", "Cable / TV top-ups (Cignal, Sky…)", "Per-store E-Load wallet & top-up"].map(f => (
              <div key={f} className="flex items-center gap-2">
                <div className="w-4 h-4 rounded-full bg-yellow-400 flex items-center justify-center shrink-0">
                  <span className="text-yellow-900 text-[9px] font-black">✓</span>
                </div>
                <p className="text-white/70 text-xs">{f}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  const topupModal = showTopup && !isAdminStore && (
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", flexDirection: "column", justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" }} onClick={() => setShowTopup(false)}>
      <div style={{ backgroundColor: "#fff", borderRadius: "24px 24px 0 0", width: "100%", padding: "0 0 0 0" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "24px 24px 12px" }}>
          <span style={{ fontWeight: 900, fontSize: 18, color: "#111" }}>Top Up E-Load Wallet</span>
          <button onClick={() => setShowTopup(false)} style={{ fontSize: 20, color: "#9ca3af", fontWeight: 700, background: "none", border: "none", cursor: "pointer", lineHeight: 1 }}>&#x2715;</button>
        </div>
        <div style={{ padding: "0 24px 16px", display: "flex", flexDirection: "column", gap: 16 }}>
          <p style={{ fontSize: 12, color: "#6b7280", margin: 0 }}>Payment via PayMongo. Funds credited after payment.</p>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: "#4b5563", display: "block", marginBottom: 4 }}>Amount (min &#x20b1;50)</label>
            <div style={{ height: 56, padding: "0 16px", borderRadius: 16, border: "1px solid #e5e7eb", display: "flex", alignItems: "center" }}>
              <span style={{ fontWeight: 900, color: "#9ca3af", marginRight: 4 }}>&#x20b1;</span>
              <span style={{ fontSize: 24, fontWeight: 900, color: "#111" }}>{topupAmount}</span>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
            {[100, 300, 500, 1000].map(amt => (
              <button key={amt} onClick={() => setTopupAmount(String(amt))}
                style={{
                  padding: "12px 0", borderRadius: 16, fontSize: 14, fontWeight: 700, border: "1px solid",
                  borderColor: topupAmount === String(amt) ? "#4f46e5" : "#e5e7eb",
                  backgroundColor: topupAmount === String(amt) ? "#4f46e5" : "#f9fafb",
                  color: topupAmount === String(amt) ? "#fff" : "#374151",
                  cursor: "pointer",
                }}>
                &#x20b1;{amt}
              </button>
            ))}
          </div>
        </div>
        <div style={{ padding: "8px 24px", paddingBottom: "max(24px, env(safe-area-inset-bottom))" }}>
          <button
            onClick={handleTopup}
            disabled={topupLoading}
            style={{
              width: "100%", padding: "16px 0", borderRadius: 16,
              backgroundColor: topupLoading ? "#a5b4fc" : "#4f46e5",
              color: "#fff", fontWeight: 900, fontSize: 16,
              border: "none", cursor: topupLoading ? "not-allowed" : "pointer",
              boxShadow: "0 4px 24px rgba(79,70,229,0.3)",
            }}
          >
            {topupLoading ? "Creating payment..." : "Pay via PayMongo"}
          </button>
        </div>
      </div>
    </div>
  )

  // ── BROWSE ──────────────────────────────────────────────────────────────────
  if (step === "browse") {
    const netColor = NETWORK_COLORS[selectedNetwork] || "#6366F1"
    return (
      <>
      {topupModal}
      <div className="min-h-screen bg-gray-50 flex flex-col">
        {/* GCash-style hero header */}
        <div className="sticky top-0 z-20" style={{ background: "linear-gradient(160deg, #4f46e5 0%, #6d28d9 60%, #7c3aed 100%)" }}>
          <div className="px-4 pt-3 pb-5">
            <div className="flex items-center justify-between mb-4">
              <button onClick={() => router.push("/ewallet")}
                className="flex items-center gap-1 text-sm font-bold text-white/80 active:text-white transition-colors">
                <ChevronLeft className="h-5 w-5" /> Back
              </button>
              <p className="font-black text-white text-base">E-Load</p>
              <button onClick={() => { loadSkus(true); refreshBalance() }} disabled={loading}
                className="p-1.5 rounded-full bg-white/20 active:bg-white/30 transition-colors">
                <RefreshCw className={`h-4 w-4 text-white ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
            {/* Virtual Account Card */}
            <div className="relative mx-1 rounded-2xl overflow-hidden" style={{ background: "linear-gradient(135deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.06) 100%)", border: "1px solid rgba(255,255,255,0.2)", backdropFilter: "blur(8px)" }}>
              <div className="absolute top-0 right-0 w-32 h-32 rounded-full opacity-10" style={{ background: "radial-gradient(circle, #fff 0%, transparent 70%)", transform: "translate(30%, -30%)" }} />
              <div className="px-4 pt-4 pb-3">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-1.5">
                    <div className="w-5 h-5 rounded-full bg-white/30" />
                    <div className="w-3 h-3 rounded-full bg-white/20 -ml-2" />
                  </div>
                  <span className="text-white/60 text-[10px] font-bold uppercase tracking-widest">
                    {isAdminStore ? "GBits API Balance" : "E-Load Wallet"}
                  </span>
                </div>
                <p className="text-white/60 text-[10px] font-bold uppercase tracking-widest mb-0.5">Available Balance</p>
                {(isAdminStore ? gbitsApiBalance : walletBalance) != null ? (
                  <p className="text-white text-[28px] font-black tracking-tight leading-none">
                    ₱{(isAdminStore ? gbitsApiBalance! : walletBalance!).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                ) : (
                  <div className="h-7 w-36 bg-white/20 rounded-lg animate-pulse" />
                )}
                <div className="flex items-end justify-between mt-3">
                  <div>
                    <p className="text-white/40 text-[9px] font-bold uppercase tracking-widest">Account</p>
                    <p className="text-white/70 text-[12px] font-mono font-bold tracking-widest">
                      •••• •••• {String(getStoreId()).slice(-4).padStart(4, "0")}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-white/40 text-[9px] font-bold uppercase tracking-widest">Store</p>
                    <p className="text-white/70 text-[11px] font-bold truncate max-w-[120px]">{storeName.current}</p>
                  </div>
                </div>
              </div>
              {/* Top Up button — only for non-admin stores */}
              {!isAdminStore && (
                <button
                  onClick={() => setShowTopup(true)}
                  className="w-full py-2.5 text-white/90 text-[12px] font-black uppercase tracking-widest active:bg-white/10 transition-colors"
                  style={{ background: "rgba(255,255,255,0.1)", borderTop: "1px solid rgba(255,255,255,0.12)" }}
                >
                  + Top Up Wallet
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col flex-1 overflow-hidden">
          {/* Product Type Tabs — circular icons */}
          <div className="bg-white border-b border-gray-100 px-3 py-3">
            <div className="flex gap-3 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
              {availableTypes.map(type => {
                const active = selectedType === type.id
                const typeColors: Record<string, string> = {
                  mobile: "#007DFE",
                  games: "#8B5CF6", 
                  cable: "#0EA5E9",
                  others: "#6B7280",
                }
                const bg = typeColors[type.id] || "#6B7280"
                return (
                  <button
                    key={type.id}
                    onClick={() => {
                      const nets =
                        type.id === "mobile" ? mobileNets :
                        type.id === "games" ? gameNets :
                        type.id === "cable" ? cableNets :
                        otherNets
                      setSelectedType(type.id)
                      setSelectedNetwork(nets[0] || "")
                      setFilter("all")
                    }}
                    className={`shrink-0 flex flex-col items-center gap-1.5 transition-all`}
                  >
                    <div
                      className={`w-14 h-14 rounded-full flex items-center justify-center transition-all ${
                        active ? "shadow-lg scale-105" : "opacity-60"
                      }`}
                      style={{ backgroundColor: bg }}
                    >
                      <span className="text-white text-xs font-black">
                        {type.label.split(" ")[0].slice(0, 3).toUpperCase()}
                      </span>
                    </div>
                    <span className={`text-[11px] font-bold ${active ? "text-gray-900" : "text-gray-500"}`}>
                      {type.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Network selector — horizontal scrollable chips */}
          <div className="bg-white border-b border-gray-100 px-3 py-3">
            {loading ? (
              <div className="flex gap-2 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
                {[1,2,3,4].map(i => <div key={i} className="h-14 w-20 rounded-2xl bg-gray-100 animate-pulse shrink-0" />)}
              </div>
            ) : (
              <div className="flex gap-2 overflow-x-auto pb-0.5" style={{ scrollbarWidth: "none" }}>
                {typeNetworks.map(net => {
                  const color = NETWORK_COLORS[net] || "#6366F1"
                  const logo = NETWORK_LOGOS[net]
                  const active = selectedNetwork === net
                  return (
                    <button
                      key={net}
                      onClick={() => { setSelectedNetwork(net); setFilter("all") }}
                      className={`shrink-0 flex flex-col items-center justify-center gap-1 px-4 py-2.5 rounded-2xl transition-all border-2 min-w-[72px] ${
                        active ? "border-transparent shadow-md" : "border-gray-100 bg-white"
                      }`}
                      style={active ? { backgroundColor: color } : {}}
                    >
                      {logo && (
                        <img src={logo} alt={net} className={`w-8 h-8 object-contain ${active ? "brightness-0 invert" : ""}`} />
                      )}
                      <span className={`text-xs font-bold tracking-tight ${active ? "text-white" : "text-gray-700"}`}>
                        {net}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Products */}
          <main className="flex-1 flex flex-col overflow-hidden">
            {/* Zero balance warning — only for non-admin stores */}
            {!isAdminStore && walletBalance !== null && walletBalance <= 0 && (
              <div className="mx-3 mt-3 bg-red-50 border border-red-200 rounded-2xl p-4 text-center">
                <p className="text-sm font-bold text-red-700 mb-1">Insufficient Wallet Balance</p>
                <p className="text-xs text-red-500 mb-3">Top up your E-Load wallet to start sending loads.</p>
                <button
                  onClick={() => setShowTopup(true)}
                  className="px-5 py-2 rounded-xl bg-red-600 text-white text-sm font-bold"
                >
                  Top Up Now
                </button>
              </div>
            )}

            {/* Search bar */}
            <div className="bg-white px-3 pt-2.5 pb-1.5">
              <input
                type="text"
                placeholder={`Search ${selectedNetwork} promos...`}
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full h-10 px-4 rounded-2xl bg-gray-100 text-[13px] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
            </div>

            {/* Category tabs */}
            {categories.length > 0 && (
              <div className="bg-white border-b border-gray-100 px-3 py-2 flex gap-2 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
                {["all", ...categories].map(c => (
                  <button
                    key={c}
                    onClick={() => setFilter(c)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
                      filter === c ? "text-white shadow-sm" : "bg-gray-100 text-gray-500"
                    }`}
                    style={filter === c ? { backgroundColor: netColor } : {}}
                  >
                    {c === "all" ? "All" : c}
                  </button>
                ))}
              </div>
            )}

            {/* Product grid */}
            <div className="flex-1 overflow-y-auto p-3">
              {loading ? (
                <div className="flex items-center justify-center h-40">
                  <Loader2 className="h-8 w-8 animate-spin text-gray-300" />
                </div>
              ) : error && filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-40 text-center px-4">
                  <AlertTriangle className="h-8 w-8 text-amber-500 mb-2" />
                  <p className="text-sm font-medium text-gray-600">E-Load not available</p>
                  <p className="text-xs text-gray-400 mt-1">{error}</p>
                  <p className="text-xs text-gray-400 mt-2">Check your GBits API credentials in environment settings.</p>
                </div>
              ) : filtered.length === 0 ? (
                <div className="flex items-center justify-center h-32">
                  <p className="text-gray-400 text-sm">No products available</p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {filtered.map(p => (
                    <button
                      key={p.promoId}
                      onClick={() => isAdminStore || (walletBalance && walletBalance > 0) ? handleBuy(p) : setShowTopup(true)}
                      disabled={!isAdminStore && walletBalance !== null && walletBalance <= 0}
                      className="bg-white rounded-2xl px-4 py-3.5 border border-gray-100 shadow-sm active:scale-[0.98] transition-all text-left flex items-center gap-3 disabled:opacity-40"
                    >
                      {/* Network logo badge */}
                      <div className="shrink-0 w-16 h-16 rounded-2xl flex items-center justify-center" style={{ backgroundColor: netColor + "18" }}>
                        {NETWORK_LOGOS[p.network] ? (
                          <img src={NETWORK_LOGOS[p.network]} alt={p.network} className="w-10 h-10 object-contain" />
                        ) : (
                          <span className="text-base font-black leading-none text-center" style={{ color: netColor }}>₱{p.amount}</span>
                        )}
                      </div>
                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-extrabold text-gray-900 leading-snug">{p.name}</p>
                        {p.description && (
                          <p className="text-xs text-gray-500 mt-0.5 leading-snug">{p.description}</p>
                        )}
                        {p.validity && (
                          <span className="inline-block mt-1.5 text-[11px] font-semibold text-white px-2 py-0.5 rounded-full" style={{ backgroundColor: netColor }}>
                            {p.validity.replace("Valid for ", "")}
                          </span>
                        )}
                      </div>
                      <ChevronRight className="shrink-0 h-5 w-5 text-gray-300" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </main>
        </div>
      </div>

      {/* Top Up Modal — only for non-admin stores */}
      {showTopup && !isAdminStore && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50">
          <div className="bg-white rounded-t-3xl w-full max-w-md flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between px-6 pt-6 pb-3 shrink-0">
              <p className="font-black text-gray-900 text-lg">Top Up E-Load Wallet</p>
              <button onClick={() => setShowTopup(false)} className="text-gray-400 text-xl font-bold leading-none">&#x2715;</button>
            </div>
            {/* Body — no keyboard-triggering input */}
            <div className="px-6 pb-4 space-y-4 shrink-0">
              <p className="text-xs text-gray-500">Payment via PayMongo. Funds credited after payment.</p>
              <div>
                <label className="text-xs font-bold text-gray-600 mb-1 block">Amount (min &#x20b1;50)</label>
                <div className="h-14 px-4 rounded-2xl border border-gray-200 flex items-center">
                  <span className="font-black text-gray-400 mr-1">&#x20b1;</span>
                  <span className="text-2xl font-black text-gray-900">{topupAmount}</span>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[100, 300, 500, 1000].map(amt => (
                  <button key={amt} onClick={() => setTopupAmount(String(amt))}
                    className={`py-3 rounded-2xl text-sm font-bold border transition-all ${
                      topupAmount === String(amt) ? "bg-indigo-600 text-white border-indigo-600" : "border-gray-200 text-gray-600 bg-gray-50"
                    }`}>
                    &#x20b1;{amt}
                  </button>
                ))}
              </div>
            </div>
            {/* Pay button — always visible, safe-area aware */}
            <div className="px-6 pt-2 pb-safe shrink-0" style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>
              <button
                onClick={handleTopup}
                disabled={topupLoading}
                className="w-full py-4 rounded-2xl bg-indigo-600 text-white font-black text-base disabled:opacity-40 shadow-lg shadow-indigo-500/30"
              >
                {topupLoading ? "Creating payment..." : "Pay via PayMongo"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
  }

  // ── PHONE INPUT ──────────────────────────────────────────────────────────────
  if (step === "phone") {
    const minLen = selectedProduct?.addressMin || 10
    const maxLen = selectedProduct?.addressMax || 11
    const isAN = selectedProduct?.addressType === "AN"
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <div className="bg-white shadow-sm px-4 py-3 flex items-center justify-between">
          <button onClick={() => setStep("browse")} className="flex items-center gap-1 text-sm font-medium px-3 py-1.5 rounded-xl transition-all active:scale-95" style={{ color: networkColor, backgroundColor: networkColor + "18" }}>
            <ChevronLeft className="h-5 w-5" /> Back
          </button>
          <p className="font-bold text-gray-800">Enter {isAN ? "Account No." : "Mobile No."}</p>
          <div className="w-14" />
        </div>

        {/* Progress */}
        <div className="px-5 pt-4 pb-2">
          <div className="flex gap-1">
            {[0, 1, 2].map(i => (
              <div key={i} className="h-1 flex-1 rounded-full" style={{ backgroundColor: i <= 0 ? networkColor : "#E5E7EB" }} />
            ))}
          </div>
          <div className="flex justify-between mt-1">
            {["Number", "Review", "Done"].map(l => <p key={l} className="text-[10px] text-gray-400">{l}</p>)}
          </div>
        </div>

        <div className="flex-1 px-4 pb-6 space-y-4">
          {/* Product summary */}
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-400">{selectedProduct?.network}</p>
              <p className="font-bold text-gray-800 text-sm">{selectedProduct?.name}</p>
              {selectedProduct?.validity && <p className="text-[10px] text-gray-400">{selectedProduct.validity}</p>}
            </div>
            <p className="text-xl font-black" style={{ color: networkColor }}>₱{selectedProduct?.amount}</p>
          </div>

          {/* Number display — tappable input supports paste & type */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <input
              type="tel"
              inputMode="numeric"
              maxLength={maxLen}
              value={phone}
              onChange={e => {
                const val = e.target.value.replace(/\D/g, "").slice(0, maxLen)
                setPhone(val)
              }}
              placeholder={isAN ? "Account #" : "09XX XXX XXXX"}
              className="w-full text-3xl font-extrabold text-gray-800 tracking-widest text-center px-4 py-5 bg-transparent focus:outline-none placeholder:text-gray-300"
            />
            {phone.length > 0 && (
              <p className="text-xs text-gray-400 text-center pb-3">{phone.length} / {maxLen} digits</p>
            )}
          </div>

          {/* Numpad */}
          <div className="grid grid-cols-3 gap-2">
            {["1","2","3","4","5","6","7","8","9","C","0","⌫"].map(key => {
              const pressed = pressedKey === key
              const isC = key === "C"
              const isDel = key === "⌫"
              return (
                <button
                  key={key}
                  onPointerDown={() => handleKeyPress(key)}
                  className={`h-14 rounded-2xl text-xl font-bold ${isDel ? "flex items-center justify-center" : ""}`}
                  style={{
                    backgroundColor: pressed
                      ? isC ? "#EF4444" : isDel ? "#6B7280" : networkColor
                      : isC ? "#FEF2F2" : isDel ? "#F3F4F6" : "#FFFFFF",
                    color: pressed ? "#FFFFFF" : isC ? "#EF4444" : isDel ? "#6B7280" : "#1F2937",
                    border: isC ? "1px solid #FECACA" : isDel ? "none" : "1px solid #F3F4F6",
                    boxShadow: isDel ? "none" : "0 1px 3px rgba(0,0,0,0.08)",
                    transform: pressed ? "scale(0.92)" : "scale(1)",
                    transition: "background-color 0.1s, transform 0.1s",
                  }}
                >
                  {isDel ? <Delete className="h-5 w-5" /> : key}
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-5 gap-2">
            <button onClick={() => setStep("browse")}
              className="col-span-2 h-13 py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-1 transition-all active:scale-95"
              style={{ color: networkColor, backgroundColor: networkColor + "18" }}>
              <ChevronLeft className="h-4 w-4" /> Back
            </button>
            <button
              onClick={() => setStep("confirm")}
              disabled={phone.length < minLen}
              className="col-span-3 h-13 py-3.5 rounded-2xl text-white font-bold text-base disabled:opacity-40 disabled:cursor-not-allowed shadow-lg transition-all active:scale-[0.98]"
              style={{ backgroundColor: phone.length >= minLen ? networkColor : undefined }}
            >
              Next →
            </button>
          </div>
        </div>
      </div>
    )
  }

  // ── CONFIRM ──────────────────────────────────────────────────────────────────
  if (step === "confirm") {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <div className="bg-white shadow-sm px-4 py-3 flex items-center justify-between">
          <button onClick={() => setStep("phone")} className="flex items-center gap-1 text-sm font-medium px-3 py-1.5 rounded-xl transition-all active:scale-95" style={{ color: networkColor, backgroundColor: networkColor + "18" }}>
            <ChevronLeft className="h-5 w-5" /> Back
          </button>
          <p className="font-bold text-gray-800">Review & Confirm</p>
          <div className="w-14" />
        </div>

        <div className="px-5 pt-4 pb-2">
          <div className="flex gap-1">
            {[0,1,2].map(i => (
              <div key={i} className="h-1 flex-1 rounded-full" style={{ backgroundColor: i <= 1 ? networkColor : "#E5E7EB" }} />
            ))}
          </div>
        </div>

        <div className="flex-1 px-4 pb-6 space-y-4 pt-2">
          {/* Amount hero */}
          <div className="rounded-2xl overflow-hidden shadow-sm">
            <div className="py-6 text-center text-white" style={{ backgroundColor: networkColor }}>
              <p className="text-sm opacity-80 mb-1">{selectedProduct?.network} · {selectedProduct?.name}</p>
              <p className="text-5xl font-black">₱{selectedProduct?.amount}</p>
              {selectedProduct?.validity && <p className="text-xs opacity-70 mt-1">{selectedProduct.validity}</p>}
            </div>
            <div className="bg-white p-4 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-400">Mobile Number</span>
                <span className="font-black text-gray-800 tracking-widest text-base">{phone}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-400">Network</span>
                <span className="font-bold text-gray-800">{selectedProduct?.network}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-400">Product</span>
                <span className="font-bold text-gray-800 text-right max-w-[60%] text-sm">{selectedProduct?.name}</span>
              </div>
              {commSettings && selectedProduct && (() => {
                const feeType = commSettings.eloadFeeType || "flat"
                const feeValue = commSettings.eloadFeeValue ?? 5
                const fee = feeType === "flat" ? feeValue : selectedProduct.amount * feeValue
                return (
                  <>
                    <div className="border-t border-gray-100 pt-2 flex justify-between items-center">
                      <span className="text-sm text-gray-400">Load Amount</span>
                      <span className="font-bold text-gray-800">₱{selectedProduct.amount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-400">Service Fee</span>
                      <span className="font-bold text-green-600">+₱{fee.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between items-center border-t border-gray-100 pt-2">
                      <span className="text-sm font-semibold text-gray-700">Total to Collect</span>
                      <span className="font-black text-gray-900 text-base">₱{(selectedProduct.amount + fee).toFixed(2)}</span>
                    </div>
                  </>
                )
              })()}
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-700 text-center">
            ⚠️ Double-check the mobile number. Load cannot be reversed.
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setStep("phone")}
              className="h-13 py-3.5 rounded-2xl bg-gray-100 text-gray-500 font-bold text-sm flex items-center justify-center gap-1">
              ✏️ Edit
            </button>
            <button onClick={reset}
              className="h-13 py-3.5 rounded-2xl bg-red-50 text-red-500 font-bold text-sm border border-red-100">
              Cancel
            </button>
          </div>

          <button
            onClick={handleConfirm}
            className="w-full py-4 rounded-2xl text-white font-extrabold text-lg shadow-xl transition-all active:scale-[0.98]"
            style={{ backgroundColor: networkColor }}
          >
            ✅ Send Load Now
          </button>
        </div>
      </div>
    )
  }

  // ── PROCESSING ───────────────────────────────────────────────────────────────
  if (step === "processing") {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center text-center space-y-5 px-6">
        <div className="relative">
          <div className="absolute inset-0 rounded-full animate-ping opacity-20" style={{ backgroundColor: networkColor }} />
          <div className="relative w-24 h-24 rounded-full flex items-center justify-center" style={{ backgroundColor: networkColor }}>
            <Loader2 className="h-12 w-12 text-white animate-spin" />
          </div>
        </div>
        <div>
          <h2 className="text-2xl font-bold text-gray-800">Processing Load</h2>
          <p className="text-gray-400 mt-1">{selectedProduct?.network} · ₱{selectedProduct?.amount}</p>
          <p className="text-gray-400 text-sm">{phone}</p>
          <p className="text-xs text-gray-300 mt-4">Please wait... do not close this screen</p>
        </div>
      </div>
    )
  }

  // ── SUCCESS ──────────────────────────────────────────────────────────────────
  if (step === "success") {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center text-center space-y-5 px-6">
        <div className="relative">
          <div className="absolute inset-0 rounded-full bg-green-100 animate-pulse" />
          <div className="relative w-28 h-28 rounded-full bg-green-500 flex items-center justify-center shadow-xl shadow-green-500/30">
            <CheckCircle className="h-14 w-14 text-white" />
          </div>
        </div>
        <div>
          <h2 className="text-3xl font-extrabold text-green-600">Load Sent!</h2>
          <p className="text-5xl font-extrabold text-gray-800 mt-2">₱{selectedProduct?.amount}</p>
          <p className="text-gray-400 mt-1">{selectedProduct?.network} · {selectedProduct?.name}</p>
          <p className="text-gray-500 font-bold tracking-widest mt-1">{phone}</p>
        </div>
        {txnId && (
          <div className="bg-white rounded-2xl px-5 py-3 shadow-sm border border-gray-100 w-full max-w-xs">
            <p className="text-[10px] text-gray-400 uppercase tracking-wider mb-1">GBits Reference No.</p>
            <p className="text-sm font-black text-gray-800 font-mono tracking-wider break-all">{txnId}</p>
          </div>
        )}
        {(isAdminStore ? gbitsApiBalance : walletBalance) != null && (
          <div className="bg-indigo-50 border border-indigo-200 rounded-2xl px-5 py-3 w-full max-w-xs">
            <p className="text-[10px] text-indigo-400 font-semibold uppercase tracking-wider mb-0.5">
              {isAdminStore ? "GBits API Balance" : "E-Load Wallet Balance"}
            </p>
            <p className="text-xl font-black text-indigo-700">
              ₱{(isAdminStore ? gbitsApiBalance! : walletBalance!).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
        )}
        <button
          onClick={reset}
          className="w-full max-w-xs py-4 rounded-2xl text-white font-bold text-lg shadow-lg flex items-center justify-center gap-2"
          style={{ backgroundColor: networkColor }}
        >
          <RotateCcw className="h-5 w-5" /> New Transaction
        </button>
      </div>
    )
  }

  // ── FAILED ───────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center text-center space-y-5 px-6">
      <div className="relative">
        <div className="absolute inset-0 rounded-full bg-red-100 animate-pulse" />
        <div className="relative w-28 h-28 rounded-full bg-red-500 flex items-center justify-center shadow-xl shadow-red-500/30">
          <XCircle className="h-14 w-14 text-white" />
        </div>
      </div>
      <div>
        <h2 className="text-3xl font-extrabold text-red-600">Failed</h2>
        <p className="text-gray-500 mt-2 max-w-xs">{error || "Transaction failed. Please try again."}</p>
      </div>
      <div className="flex gap-3 w-full max-w-xs">
        <button onClick={reset} className="flex-1 py-3.5 rounded-2xl bg-gray-100 text-gray-500 font-bold">Cancel</button>
        <button
          onClick={() => { setError(""); setStep("confirm") }}
          className="flex-1 py-3.5 rounded-2xl text-white font-bold flex items-center justify-center gap-2"
          style={{ backgroundColor: networkColor }}
        >
          <RotateCcw className="h-4 w-4" /> Retry
        </button>
      </div>
    </div>
  )
}
