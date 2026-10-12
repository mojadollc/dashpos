"use client"

import { useState, useEffect, useRef, useMemo, useCallback } from "react"
import { TrendingUp, ShoppingCart, Wallet, Download, CalendarDays, Receipt, BadgeDollarSign, CircleDollarSign, ChevronDown, ArrowUpRight, Activity, Cigarette, Package } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DateRangePicker } from "@/components/reports/date-range-picker"
import dynamic from "next/dynamic"
// recharts pulls in a sizeable chunk of its own — split it out of the main
// reports bundle so tapping into Reports doesn't wait on chart code to parse.
const ProfitChart = dynamic(
  () => import("@/components/reports/profit-chart").then(m => m.ProfitChart),
  { ssr: false, loading: () => <div className="h-[300px] w-full animate-pulse bg-muted/30 rounded-lg" /> }
)
const SalesReport = dynamic(
  () => import("@/components/reports/sales-report").then(m => m.SalesReport),
  { ssr: false, loading: () => <div className="h-40 w-full animate-pulse bg-muted/30 rounded-lg" /> }
)
const ProductBreakdown = dynamic(
  () => import("@/components/reports/sales-report").then(m => m.ProductBreakdown),
  { ssr: false, loading: () => <div className="h-40 w-full animate-pulse bg-muted/30 rounded-lg" /> }
)
const EWalletReport = dynamic(
  () => import("@/components/reports/ewallet-report").then(m => m.EWalletReport),
  { ssr: false, loading: () => <div className="h-40 w-full animate-pulse bg-muted/30 rounded-lg" /> }
)
const TobaccoReport = dynamic(
  () => import("@/components/reports/tobacco-report").then(m => m.TobaccoReport),
  { ssr: false, loading: () => <div className="h-40 w-full animate-pulse bg-muted/30 rounded-lg" /> }
)
import { MobileAppShell, MobileCard, MobileSectionHeader } from "@/components/mobile-app-shell"

// ── Shimmer primitive ─────────────────────────────────────────────────────────
function Shimmer({ className = "" }: { className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-lg bg-muted ${className}`}>
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.4s_infinite] bg-gradient-to-r from-transparent via-white/60 to-transparent" />
    </div>
  )
}

// Skeleton for the Today's Performance grid (mobile)
function TodayCardSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3">
      {[0,1,2,3].map(i => (
        <div key={i} className="bg-background rounded-xl p-3 border space-y-2">
          <Shimmer className="h-3 w-20" />
          <Shimmer className="h-5 w-28" />
          <Shimmer className="h-3 w-16" />
        </div>
      ))}
      <div className="bg-background rounded-xl p-3 border col-span-2 space-y-2">
        <Shimmer className="h-3 w-32" />
        <div className="flex gap-4">
          <Shimmer className="h-4 w-20" />
          <Shimmer className="h-4 w-20" />
        </div>
      </div>
    </div>
  )
}

// Skeleton for the period summary cards grid (mobile)
function StatCardsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3">
      {[0,1,2,3,4].map(i => (
        <div key={i} className={`rounded-xl border p-3 space-y-2 ${i === 4 ? "col-span-2" : ""}`}>
          <Shimmer className="h-3 w-24" />
          <Shimmer className="h-5 w-28" />
          <Shimmer className="h-3 w-20" />
        </div>
      ))}
    </div>
  )
}

// Skeleton for desktop summary cards
function DesktopStatCardsSkeleton() {
  return (
    <div className="mb-4 grid gap-2 md:grid-cols-2 lg:grid-cols-4">
      {[0,1,2,3].map(i => (
        <div key={i} className="rounded-xl border p-3 space-y-2">
          <Shimmer className="h-3 w-28" />
          <Shimmer className="h-6 w-32" />
          <Shimmer className="h-3 w-24" />
        </div>
      ))}
    </div>
  )
}

// Skeleton for desktop Today's Sales card
function DesktopTodaySkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
      {[0,1,2,3,4].map(i => (
        <div key={i} className="rounded-lg border p-3 space-y-2">
          <Shimmer className="h-3 w-20" />
          <Shimmer className="h-7 w-28" />
          <Shimmer className="h-3 w-16" />
        </div>
      ))}
    </div>
  )
}
import { useAuth } from "@/hooks/use-auth"
import { useSubscription } from "@/hooks/use-subscription"
import { getStoreId } from "@/lib/store-id"
import {
  subscribeReports,
  invalidateReports,
} from "@/lib/reports/reports-store"
import { todayStartPH, toPHDateString } from "@/lib/ph-time"
import { getMemCache as getPosMemCache } from "@/lib/pos/product-store"
import type { Sale, EWalletTransaction, Product } from "@/lib/firebase/types"

// ── CSV helpers ────────────────────────────────────────────────────────────────

function escapeCell(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val)
  return `"${s.replace(/"/g, '""')}"`
}

function buildCSV(headers: string[], rows: unknown[][]): string {
  return [headers.map(escapeCell).join(","), ...rows.map(r => r.map(escapeCell).join(","))].join("\n")
}

function downloadCSV(csv: string, filename: string) {
  const blob = new Blob(["\uFEFF" + csv, ""], { type: "text/csv;charset=utf-8;" })
  const a = document.createElement("a")
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

function fmtDate(ts: any): string {
  if (!ts) return ""
  const d: Date = ts.toDate ? ts.toDate() : new Date(ts)
  return d.toLocaleString("en-PH", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: true })
}

function fmtDateOnly(ts: any): string {
  if (!ts) return ""
  const d: Date = ts.toDate ? ts.toDate() : new Date(ts)
  return d.toLocaleDateString("en-PH", { year: "numeric", month: "2-digit", day: "2-digit" })
}

// ── Export functions ───────────────────────────────────────────────────────────

function exportSalesSummary(sales: Sale[], label: string) {
  const headers = [
    "Sale ID", "Date & Time", "Payment Method", "Status",
    "# Items", "Total Items Qty", "Gross Sales (₱)", "Cost of Goods (₱)", "Net Profit (₱)",
  ]
  const rows = sales.map(s => {
    const items = s.items ?? []
    const cog = items.reduce((sum, i) => sum + i.cost * i.quantity, 0)
    // use stored sale.profit to match what is displayed on screen
    const profit = s.profit
    const totalQty = items.reduce((sum, i) => sum + i.quantity, 0)
    return [
      s.id ?? "", fmtDate(s.createdAt), s.paymentMethod.toUpperCase(), s.status,
      items.length, totalQty, s.total.toFixed(2), cog.toFixed(2), profit.toFixed(2),
    ]
  })
  // Summary footer
  const totalGross = sales.reduce((sum, s) => sum + s.total, 0)
  const totalCOG = sales.reduce((sum, s) => sum + (s.items ?? []).reduce((p, i) => p + i.cost * i.quantity, 0), 0)
  const totalProfit = sales.reduce((sum, s) => sum + s.profit, 0)
  rows.push(["", "", "", "TOTAL", "", "", totalGross.toFixed(2), totalCOG.toFixed(2), totalProfit.toFixed(2)])
  downloadCSV(buildCSV(headers, rows), `sales-summary_${label}.csv`)
}

function exportSalesLineItems(sales: Sale[], label: string) {
  const headers = [
    "Sale ID", "Date", "Payment Method",
    "Product Name", "Qty", "Unit Price (₱)", "Unit Cost (₱)", "Subtotal (₱)", "Item Profit (₱)",
  ]
  const rows: unknown[][] = []
  for (const s of sales) {
    for (const item of (s.items ?? [])) {
      rows.push([
        s.id ?? "", fmtDate(s.createdAt), s.paymentMethod.toUpperCase(),
        item.productName, item.quantity,
        item.price.toFixed(2), item.cost.toFixed(2),
        item.subtotal.toFixed(2),
        ((item.price - item.cost) * item.quantity).toFixed(2),
      ])
    }
  }
  downloadCSV(buildCSV(headers, rows), `sales-line-items_${label}.csv`)
}

function exportDailySummary(sales: Sale[], label: string) {
  // Group by date
  const map = new Map<string, { gross: number; cog: number; profit: number; txCount: number; itemsSold: number }>()
  for (const s of sales) {
    const date = fmtDateOnly(s.createdAt)
    const cog = (s.items ?? []).reduce((sum, i) => sum + i.cost * i.quantity, 0)
    const profit = (s.items ?? []).reduce((sum, i) => sum + (i.price - i.cost) * i.quantity, 0)
    const qty = (s.items ?? []).reduce((sum, i) => sum + i.quantity, 0)
    const ex = map.get(date)
    if (ex) { ex.gross += s.total; ex.cog += cog; ex.profit += profit; ex.txCount++; ex.itemsSold += qty }
    else map.set(date, { gross: s.total, cog, profit, txCount: 1, itemsSold: qty })
  }
  const headers = ["Date", "Transactions", "Items Sold", "Gross Sales (₱)", "Cost of Goods (₱)", "Net Profit (₱)", "Profit Margin (%)"]
  const rows = Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, d]) => [
      date, d.txCount, d.itemsSold,
      d.gross.toFixed(2), d.cog.toFixed(2), d.profit.toFixed(2),
      d.gross > 0 ? ((d.profit / d.gross) * 100).toFixed(1) : "0.0",
    ])
  downloadCSV(buildCSV(headers, rows), `daily-summary_${label}.csv`)
}

function exportProductPerformance(sales: Sale[], label: string) {
  const map = new Map<string, { name: string; qty: number; revenue: number; cog: number; profit: number; txCount: number }>()
  for (const s of sales) {
    for (const item of (s.items ?? [])) {
      const ex = map.get(item.productId)
      const itemProfit = (item.price - item.cost) * item.quantity
      if (ex) { ex.qty += item.quantity; ex.revenue += item.subtotal; ex.cog += item.cost * item.quantity; ex.profit += itemProfit; ex.txCount++ }
      else map.set(item.productId, { name: item.productName, qty: item.quantity, revenue: item.subtotal, cog: item.cost * item.quantity, profit: itemProfit, txCount: 1 })
    }
  }
  const headers = ["Product Name", "Times Sold", "Total Qty Sold", "Total Revenue (₱)", "Total Cost (₱)", "Total Profit (₱)", "Profit Margin (%)"]
  const rows = Array.from(map.values())
    .sort((a, b) => b.qty - a.qty)
    .map(p => [
      p.name, p.txCount, p.qty,
      p.revenue.toFixed(2), p.cog.toFixed(2), p.profit.toFixed(2),
      p.revenue > 0 ? ((p.profit / p.revenue) * 100).toFixed(1) : "0.0",
    ])
  downloadCSV(buildCSV(headers, rows), `product-performance_${label}.csv`)
}

function exportEWallet(txns: EWalletTransaction[], label: string) {
  const headers = [
    "Transaction ID", "Date & Time", "Type", "Provider",
    "Amount (₱)", "Commission Rate (%)", "Commission (₱)", "Profit (₱)",
    "Customer Name", "Customer Number", "Reference #", "Status",
  ]
  const rows = txns.map(t => [
    t.id ?? "", fmtDate(t.createdAt),
    t.type.toUpperCase(), t.provider.toUpperCase(),
    t.amount.toFixed(2), (t.commissionRate * 100).toFixed(2),
    t.commission.toFixed(2), t.commission.toFixed(2),
    t.customerName ?? "", t.customerNumber ?? "",
    t.referenceNumber, t.status,
  ])
  const totalAmt = txns.reduce((s, t) => s + t.amount, 0)
  const totalComm = txns.reduce((s, t) => s + t.commission, 0)
  const totalProfit = txns.reduce((s, t) => s + t.commission, 0)
  rows.push(["", "", "", "TOTAL", totalAmt.toFixed(2), "", totalComm.toFixed(2), totalProfit.toFixed(2), "", "", "", ""])
  downloadCSV(buildCSV(headers, rows), `ewallet-transactions_${label}.csv`)
}

function exportInventorySnapshot(products: Product[], label: string) {
  const headers = [
    "Product Name", "Barcode", "Category", "Unit",
    "Cost Price (₱)", "Selling Price (₱)", "Sale Price (₱)", "On Sale",
    "Stock", "Stock Value (₱)", "Status",
  ]
  const rows = products.map(p => [
    p.name, p.barcode, p.category, p.unit ?? "",
    p.cost.toFixed(2), p.price.toFixed(2),
    p.salePrice ? p.salePrice.toFixed(2) : "",
    p.onSale ? "YES" : "NO",
    p.stock,
    (p.cost * p.stock).toFixed(2),
    p.stock === 0 ? "Out of Stock" : p.stock <= 5 ? "Low Stock" : "In Stock",
  ])
  const totalValue = products.reduce((s, p) => s + p.cost * p.stock, 0)
  rows.push(["", "", "", "", "", "", "", "", "TOTAL VALUE", totalValue.toFixed(2), ""])
  downloadCSV(buildCSV(headers, rows), `inventory-snapshot_${label}.csv`)
}

// ── Page ───────────────────────────────────────────────────────────────────────

// Default 7-day range — computed fresh each time to avoid stale "to" date
function getDefaultRange() {
  const from = new Date(todayStartPH())
  from.setDate(from.getDate() - 6)
  return { from, to: new Date() }
}

export default function ReportsPage() {
  const { isCashier } = useAuth()
  const { features, tier } = useSubscription()
  const canExport = features.exportData && tier !== "basic"

  const [sales, setSales] = useState<Sale[]>([])
  const [ewalletTransactions, setEWalletTransactions] = useState<EWalletTransaction[]>([])
  const [billPayments, setBillPayments] = useState<any[]>([])
  const [products, setProducts] = useState<Product[]>(() => getPosMemCache() as unknown as Product[])
  const [todaySales, setTodaySales] = useState<Sale[]>([])
  const [todayEwalletTransactions, setTodayEwalletTransactions] = useState<EWalletTransaction[]>([])
  const [tobaccoProductIds, setTobaccoProductIds] = useState<Set<string>>(() => {
    const posCache = getPosMemCache()
    return new Set(posCache.filter(p => {
      const c = (p.category || "").trim().toLowerCase()
      return c === "tobacco" || c === "cigarette" || c === "cigarettes" || c.includes("tobacco") || c.includes("cigarette")
    }).map(p => p.id!))
  })
  const [tobaccoIdsFromApi, setTobaccoIdsFromApi] = useState<Set<string>>(new Set())
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const productsLoadedRef = useRef<string>("")
  // Default to last 7 days — computed fresh on mount so "to" is always now
  const [dateRange, setDateRange] = useState<{ from: Date; to: Date }>(getDefaultRange)

  // dateRangeRef always holds the latest range so subscriber callbacks never use stale closure
  const dateRangeRef = useRef(dateRange)
  useEffect(() => { dateRangeRef.current = dateRange }, [dateRange])

  const fetchAll = useCallback((storeId: string, range: { from: Date; to: Date }) => {
    setIsLoading(true)
    setLoadError(null)

    const params = new URLSearchParams({ storeId })
    params.set("from", toPHDateString(range.from))
    params.set("to", toPHDateString(range.to))

    // All three fetches go directly to the database — no cache
    Promise.all([
      fetch(`/api/sales?${params}`, { cache: "no-store" }).then(r => r.json()),
      fetch(`/api/ewallet-transactions?${params}`, { cache: "no-store" }).then(r => r.json()),
      fetch(`/api/bill-payments?${params}`, { cache: "no-store" }).then(r => r.json()),
    ])
      .then(([salesJson, ewalletJson, billsJson]) => {
        setSales(salesJson.data ?? [])
        setEWalletTransactions(ewalletJson.data ?? [])
        setBillPayments(billsJson.data ?? [])
      })
      .catch(err => setLoadError(err.message))
      .finally(() => setIsLoading(false))

    // Today's sales + ewallet — always separate queries so Today card is accurate regardless of range
    const todayStr = toPHDateString(new Date())
    fetch(`/api/sales?storeId=${storeId}&from=${todayStr}&to=${todayStr}`, { cache: "no-store" })
      .then(r => r.json())
      .then(({ data }) => { if (Array.isArray(data)) setTodaySales(data) })
      .catch(() => {})
    fetch(`/api/ewallet-transactions?storeId=${storeId}&from=${todayStr}&to=${todayStr}`, { cache: "no-store" })
      .then(r => r.json())
      .then(({ data }) => { if (Array.isArray(data)) setTodayEwalletTransactions(data) })
      .catch(() => {})

    // Tobacco product IDs for the Today card
    fetch(`/api/reports/tobacco?storeId=${storeId}`, { cache: "no-store" })
      .then(r => r.json())
      .then(({ data }) => {
        if (data?.grossIncome) {
          setTobaccoIdsFromApi(new Set(data.grossIncome.map((r: { productId: string }) => r.productId)))
        }
      })
      .catch(() => {})

    // Products from POS memory cache
    if (productsLoadedRef.current !== storeId) {
      const posCache = getPosMemCache()
      if (posCache.length > 0) {
        setProducts(posCache as unknown as Product[])
        setTobaccoProductIds(new Set(
          posCache.filter(p => {
            const c = (p.category || "").trim().toLowerCase()
            return c === "tobacco" || c === "cigarette" || c === "cigarettes" || c.includes("tobacco") || c.includes("cigarette")
          }).map(p => p.id!)
        ))
        productsLoadedRef.current = storeId
      }
    }
  }, [])

  useEffect(() => {
    const storeId = getStoreId()
    if (!storeId) { setIsLoading(false); return }

    fetchAll(storeId, dateRange)

    // Re-fetch from DB whenever a sale completes — uses ref so range is always current
    const unsub = subscribeReports(() => {
      fetchAll(storeId, dateRangeRef.current)
    })

    return unsub
  }, [dateRange, fetchAll])

  const loadData = () => {
    const storeId = getStoreId()
    if (!storeId) return
    invalidateReports()
    fetchAll(storeId, dateRangeRef.current)
  }

  // Instantly mark a sale as voided in local state — no wait for API reload
  const handleVoidLocal = (saleId: string) => {
    setSales(prev => prev.map(s => s.id === saleId ? { ...s, status: "voided" } : s))
    setTodaySales(prev => prev.map(s => s.id === saleId ? { ...s, status: "voided" } : s))
  }

  const stats = useMemo(() => {
    const activeSales = sales.filter(s => (s.status as string) !== "voided")
    const salesGross = activeSales.reduce((sum, s) => sum + s.total, 0)
    const salesProfit = activeSales.reduce((sum, s) => sum + s.profit, 0)
    const ewalletGross = ewalletTransactions.reduce((sum, t) => sum + t.amount, 0)
    const ewalletProfit = ewalletTransactions.reduce((sum, t) => sum + t.commission, 0)
    const billsRevenue = billPayments.reduce((sum, t) => sum + t.totalAmount, 0)
    const billsServiceFee = billPayments.reduce((sum, t) => sum + t.serviceFee, 0)
    return {
      // totalRevenue = store's actual earned revenue, not e-wallet pass-through volume
      totalRevenue: salesGross + ewalletProfit + billsServiceFee,
      totalProfit: salesProfit + ewalletProfit + billsServiceFee,
      salesRevenue: salesGross, salesProfit,
      ewalletRevenue: ewalletGross, ewalletProfit,
      billsRevenue, billsServiceFee,
      totalSales: activeSales.length,
      totalEWalletTransactions: ewalletTransactions.length,
      totalBillPayments: billPayments.length,
    }
  }, [sales, ewalletTransactions, billPayments])

  const today = useMemo(() => {
    const activeTodaySales = todaySales.filter(s => (s.status as string) !== "voided")
    const todayEwallet = todayEwalletTransactions
    const gross = activeTodaySales.reduce((sum, s) => sum + s.total, 0)
    const profit = activeTodaySales.reduce((sum, s) => sum + s.profit, 0)
    const txCount = activeTodaySales.length
    const itemsSold = activeTodaySales.reduce((sum, s) => sum + (s.items ?? []).reduce((n, i) => n + i.quantity, 0), 0)
    const eGross = todayEwallet.reduce((sum, t) => sum + t.amount, 0)
    const eProfit = todayEwallet.reduce((sum, t) => sum + t.commission, 0)
    const effectiveTobaccoIds = tobaccoIdsFromApi.size > 0 ? tobaccoIdsFromApi : tobaccoProductIds
    const tobaccoGross  = activeTodaySales.reduce((sum, s) => sum + (s.items ?? []).filter(i => effectiveTobaccoIds.has(i.productId)).reduce((p, i) => p + i.subtotal, 0), 0)
    const tobaccoProfit = activeTodaySales.reduce((sum, s) => sum + (s.items ?? []).filter(i => effectiveTobaccoIds.has(i.productId)).reduce((p, i) => p + (i.price - i.cost) * i.quantity, 0), 0)
    const topItems = Object.values(
      activeTodaySales.flatMap(s => s.items ?? []).reduce((acc, i) => {
        if (!acc[i.productId]) acc[i.productId] = { name: i.productName, qty: 0, revenue: 0 }
        acc[i.productId].qty += i.quantity
        acc[i.productId].revenue += i.subtotal
        return acc
      }, {} as Record<string, { name: string; qty: number; revenue: number }>)
    ).sort((a, b) => b.qty - a.qty).slice(0, 5)
    return { gross, profit, txCount, itemsSold, eGross, eProfit, tobaccoGross, tobaccoProfit, topItems }
  }, [todaySales, todayEwalletTransactions, tobaccoProductIds, tobaccoIdsFromApi])
  const todayFormatted = new Date().toLocaleDateString("en-PH", { weekday: "long", year: "numeric", month: "long", day: "numeric" })

  const rangeLabel = `${dateRange.from.toLocaleDateString("en-CA")}_to_${dateRange.to.toLocaleDateString("en-CA")}`

  return (
    <MobileAppShell
      title="Reports"
      subtitle="Sales & analytics"
      headerAction={
        <div className="flex items-center gap-2">
          <DateRangePicker dateRange={dateRange} setDateRange={setDateRange} />
          {!isCashier && (
            canExport ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-1.5 h-9">
                    <Download className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Export</span>
                    <ChevronDown className="h-3 w-3 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">Sales Reports</div>
                  <DropdownMenuItem
                    disabled={sales.length === 0}
                    onClick={() => exportSalesSummary(sales, rangeLabel)}
                  >
                    <Download className="h-3.5 w-3.5 mr-2" />
                    Sales Summary
                    <span className="ml-auto text-xs text-muted-foreground">{sales.length} tx</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={sales.length === 0}
                    onClick={() => exportSalesLineItems(sales, rangeLabel)}
                  >
                    <Download className="h-3.5 w-3.5 mr-2" />
                    Sales Line Items
                    <span className="ml-auto text-xs text-muted-foreground">per product</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={sales.length === 0}
                    onClick={() => exportDailySummary(sales, rangeLabel)}
                  >
                    <Download className="h-3.5 w-3.5 mr-2" />
                    Daily Breakdown
                    <span className="ml-auto text-xs text-muted-foreground">by day</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={sales.length === 0}
                    onClick={() => exportProductPerformance(sales, rangeLabel)}
                  >
                    <Download className="h-3.5 w-3.5 mr-2" />
                    Product Performance
                    <span className="ml-auto text-xs text-muted-foreground">top sellers</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">E-Wallet & Inventory</div>
                  <DropdownMenuItem
                    disabled={ewalletTransactions.length === 0}
                    onClick={() => exportEWallet(ewalletTransactions, rangeLabel)}
                  >
                    <Download className="h-3.5 w-3.5 mr-2" />
                    E-Wallet Transactions
                    <span className="ml-auto text-xs text-muted-foreground">{ewalletTransactions.length} tx</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={products.length === 0}
                    onClick={() => exportInventorySnapshot(products, new Date().toLocaleDateString("en-CA"))}
                  >
                    <Download className="h-3.5 w-3.5 mr-2" />
                    Inventory Snapshot
                    <span className="ml-auto text-xs text-muted-foreground">{products.length} items</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button variant="outline" size="sm" disabled className="gap-1.5 opacity-60 cursor-not-allowed h-9" title="Upgrade to Gold or Enterprise to export reports">
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Export</span>
                <span className="ml-1 text-[9px] bg-yellow-100 text-yellow-700 px-1 py-0.5 rounded-full font-semibold">PRO</span>
              </Button>
            )
          )}
        </div>
      }
    >
      {/* Mobile View */}
      <div className="md:hidden space-y-4">
        {loadError && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-[12px] text-red-700 font-mono break-all">
            ❌ {loadError}
          </div>
        )}
        {/* Today's Performance Card */}
        <div className="rounded-3xl overflow-hidden shadow-lg" style={{ background: "linear-gradient(160deg, #e65100 0%, #FF8F00 40%, #FBC02D 100%)" }}>
          <div className="px-5 pt-5 pb-4">
            <div className="flex items-center gap-2 mb-1">
              <Activity className="h-4 w-4 text-black/50" />
              <div className="text-black/60 text-[11px] font-bold uppercase tracking-widest">Today's Performance</div>
            </div>
            <div className="text-black/50 text-[11px] mb-3">{todayFormatted}</div>
            {isLoading ? <TodayCardSkeleton /> : (
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-black/10 rounded-2xl px-3 py-2.5 text-center backdrop-blur-sm">
                  <p className="text-[13px] font-black text-black/80">₱{today.gross.toLocaleString("en-PH", { minimumFractionDigits: 0 })}</p>
                  <p className="text-black/50 text-[10px] font-semibold mt-0.5">Gross Sales</p>
                </div>
                <div className="bg-black/10 rounded-2xl px-3 py-2.5 text-center backdrop-blur-sm">
                  <p className="text-[13px] font-black text-black/80">₱{today.profit.toLocaleString("en-PH", { minimumFractionDigits: 0 })}</p>
                  <p className="text-black/50 text-[10px] font-semibold mt-0.5">Net Profit</p>
                </div>
                <div className="bg-black/10 rounded-2xl px-3 py-2.5 text-center backdrop-blur-sm">
                  <p className="text-[13px] font-black text-black/80">₱{today.eGross.toLocaleString("en-PH", { minimumFractionDigits: 0 })}</p>
                  <p className="text-black/50 text-[10px] font-semibold mt-0.5">E-Wallet</p>
                </div>
              </div>
            )}
          </div>
          {!isLoading && (
            <div className="bg-white px-5 pt-4 pb-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-gray-50 rounded-2xl p-3 border border-gray-100">
                  <div className="flex items-center gap-1 mb-1">
                    <Receipt className="h-3 w-3 text-muted-foreground" />
                    <span className="text-[11px] text-muted-foreground">Gross Sales</span>
                  </div>
                  <div className="text-[15px] font-bold text-blue-600 truncate">₱{today.gross.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{today.txCount} txn{today.txCount !== 1 ? "s" : ""}</div>
                </div>
                <div className="bg-gray-50 rounded-2xl p-3 border border-gray-100">
                  <div className="flex items-center gap-1 mb-1">
                    <TrendingUp className="h-3 w-3 text-muted-foreground" />
                    <span className="text-[11px] text-muted-foreground">Net Profit</span>
                  </div>
                  <div className="text-[15px] font-bold text-green-600 truncate">₱{today.profit.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{today.itemsSold} items sold</div>
                </div>
                <div className="bg-gray-50 rounded-2xl p-3 border border-gray-100">
                  <div className="flex items-center gap-1 mb-1">
                    <Wallet className="h-3 w-3 text-muted-foreground" />
                    <span className="text-[11px] text-muted-foreground">E-Wallet</span>
                  </div>
                  <div className="text-[15px] font-bold text-violet-600 truncate">₱{today.eGross.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">₱{today.eProfit.toFixed(2)} comm.</div>
                </div>
                <div className="bg-gray-50 rounded-2xl p-3 border border-gray-100">
                  <div className="flex items-center gap-1 mb-1">
                    <CircleDollarSign className="h-3 w-3 text-muted-foreground" />
                    <span className="text-[11px] text-muted-foreground">Today's Net Profit</span>
                  </div>
                  <div className="text-[15px] font-bold text-orange-600 truncate">₱{(today.profit + today.eProfit).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">Sales profit + E-Wallet comm.</div>
                </div>
                <div className="bg-amber-50 rounded-2xl p-3 border border-amber-100 col-span-2">
                  <div className="flex items-center gap-1 mb-1">
                    <Cigarette className="h-3 w-3 text-amber-600" />
                    <span className="text-[11px] text-muted-foreground">Tobacco (incl. in totals)</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <div>
                      <div className="text-[13px] font-bold text-amber-600">₱{today.tobaccoGross.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                      <div className="text-[10px] text-muted-foreground">Gross (collected)</div>
                    </div>
                    <div className="text-muted-foreground/30">|</div>
                    <div>
                      <div className="text-[13px] font-bold text-green-600">₱{today.tobaccoProfit.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                      <div className="text-[10px] text-muted-foreground">Net profit</div>
                    </div>
                  </div>
                </div>
              </div>
              {today.topItems.length > 0 && (
                <div className="pt-1 border-t border-gray-100">
                  <p className="text-xs font-semibold text-muted-foreground mb-2">Top Selling Today</p>
                  <div className="flex flex-wrap gap-2">
                    {today.topItems.map((item, i) => (
                      <Badge key={i} variant="secondary" className="text-xs">
                        {item.name} × {item.qty}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Period Summary Cards */}
        {isLoading ? <StatCardsSkeleton /> : <div className="grid grid-cols-2 gap-3">
          <div className="bg-white rounded-2xl border border-green-100 p-3 shadow-sm">
            <div className="flex items-center gap-1.5 mb-1.5">
              <div className="p-1.5 bg-green-500 rounded-xl">
                <ArrowUpRight className="h-3.5 w-3.5 text-white" />
              </div>
              <span className="text-[11px] text-muted-foreground font-semibold">Total Gross Revenue</span>
            </div>
            <div className="text-[15px] font-black text-green-600 truncate">₱{stats.totalRevenue.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">All Sales + E-Wallet</div>
          </div>

          <div className="bg-white rounded-2xl border border-emerald-100 p-3 shadow-sm">
            <div className="flex items-center gap-1.5 mb-1.5">
              <div className="p-1.5 bg-emerald-500 rounded-xl">
                <TrendingUp className="h-3.5 w-3.5 text-white" />
              </div>
              <span className="text-[11px] text-muted-foreground font-semibold">Overall Net Profit</span>
            </div>
            <div className="text-[15px] font-black text-emerald-600 truncate">₱{stats.totalProfit.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">After COGS + E-Wallet comm.</div>
          </div>

          <div className="bg-white rounded-2xl border border-blue-100 p-3 shadow-sm">
            <div className="flex items-center gap-1.5 mb-1.5">
              <div className="p-1.5 bg-blue-500 rounded-xl">
                <ShoppingCart className="h-3.5 w-3.5 text-white" />
              </div>
              <span className="text-[11px] text-muted-foreground font-semibold">Sales of Goods</span>
            </div>
            <div className="text-[15px] font-black text-blue-600 truncate">₱{stats.salesRevenue.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            <div className="text-[11px] text-green-600 font-semibold mt-0.5 truncate">Profit: ₱{stats.salesProfit.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          </div>

          <div className="bg-white rounded-2xl border border-violet-100 p-3 shadow-sm">
            <div className="flex items-center gap-1.5 mb-1.5">
              <div className="p-1.5 bg-violet-500 rounded-xl">
                <Wallet className="h-3.5 w-3.5 text-white" />
              </div>
              <span className="text-[11px] text-muted-foreground font-semibold">E-Wallet</span>
            </div>
            <div className="text-[15px] font-black text-violet-600 truncate">₱{stats.ewalletRevenue.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            <div className="text-[11px] text-green-600 font-semibold mt-0.5 truncate">Comm: ₱{stats.ewalletProfit.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          </div>

          <div className="bg-white rounded-2xl border border-sky-100 p-3 shadow-sm">
            <div className="flex items-center gap-1.5 mb-1.5">
              <div className="p-1.5 bg-sky-600 rounded-xl">
                <Receipt className="h-3.5 w-3.5 text-white" />
              </div>
              <span className="text-[11px] text-muted-foreground font-semibold">Bills ({stats.totalBillPayments})</span>
            </div>
            <div className="text-[15px] font-black text-sky-700 truncate">₱{stats.billsRevenue.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            <div className="text-[11px] text-green-600 font-semibold mt-0.5 truncate">Fee: ₱{stats.billsServiceFee.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          </div>
        </div>}

        {/* Profit Chart */}
        <div>
          <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-2">Profit Tracker</p>
          <div className="bg-white rounded-3xl border border-border/40 shadow-sm p-4">
            <ProfitChart sales={sales} ewalletTransactions={ewalletTransactions} isLoading={isLoading} tobaccoProductIds={tobaccoIdsFromApi.size > 0 ? tobaccoIdsFromApi : tobaccoProductIds} />
          </div>
        </div>

        {/* Period Transactions */}
        <div>
          <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-2">Sales Report</p>
          <Tabs defaultValue="sales" className="w-full">
            <div className="sticky top-[52px] z-30 bg-background pb-2">
              <TabsList className="w-full grid grid-cols-4 h-10">
                <TabsTrigger value="sales" className="gap-1 text-[11px] data-[state=active]:bg-green-500 data-[state=active]:text-white">
                  <ShoppingCart className="h-3 w-3" />
                  Sales
                </TabsTrigger>
                <TabsTrigger value="products" className="gap-1 text-[11px] data-[state=active]:bg-orange-500 data-[state=active]:text-white">
                  <Package className="h-3 w-3" />
                  Products
                </TabsTrigger>
                <TabsTrigger value="ewallet" className="gap-1 text-[11px] data-[state=active]:bg-blue-500 data-[state=active]:text-white">
                  <Wallet className="h-3 w-3" />
                  E-Wallet
                </TabsTrigger>
                <TabsTrigger value="tobacco" className="gap-1 text-[11px] data-[state=active]:bg-amber-500 data-[state=active]:text-white">
                  <Cigarette className="h-3 w-3" />
                  Tobacco
                </TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="sales" className="mt-0">
              <SalesReport sales={sales} isLoading={isLoading} onRefresh={loadData} onVoid={handleVoidLocal} />
            </TabsContent>
            <TabsContent value="products" className="mt-0">
              <ProductBreakdown sales={sales} isLoading={isLoading} />
            </TabsContent>
            <TabsContent value="ewallet" className="mt-0">
              <EWalletReport transactions={ewalletTransactions} isLoading={isLoading} />
            </TabsContent>
            <TabsContent value="tobacco" className="mt-0" forceMount>
              <TobaccoReport dateRange={dateRange} isLoading={isLoading} />
            </TabsContent>
          </Tabs>
        </div>
      </div>

      {/* Desktop View */}
      <div className="hidden md:block">
        {/* Today's Sales */}
        <div className="mb-4 rounded-3xl overflow-hidden shadow-lg" style={{ background: "linear-gradient(135deg, #e65100 0%, #FF8F00 50%, #FBC02D 100%)" }}>
          <div className="px-8 py-5">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-black/50" />
                <span className="text-black/80 font-black text-sm">Today's Sales</span>
              </div>
              <span className="text-black/50 text-xs">{todayFormatted}</span>
            </div>
            {!isLoading && (
              <div className="grid grid-cols-3 gap-2 mt-3">
                <div className="bg-black/10 rounded-2xl px-3 py-2.5 text-center backdrop-blur-sm">
                  <p className="text-[14px] font-black text-black/80">₱{today.gross.toFixed(2)}</p>
                  <p className="text-black/50 text-[10px] font-semibold mt-0.5">Gross Sales</p>
                </div>
                <div className="bg-black/10 rounded-2xl px-3 py-2.5 text-center backdrop-blur-sm">
                  <p className="text-[14px] font-black text-black/80">₱{today.profit.toFixed(2)}</p>
                  <p className="text-black/50 text-[10px] font-semibold mt-0.5">Net Profit</p>
                </div>
                <div className="bg-black/10 rounded-2xl px-3 py-2.5 text-center backdrop-blur-sm">
                  <p className="text-[14px] font-black text-black/80">₱{today.eGross.toFixed(2)}</p>
                  <p className="text-black/50 text-[10px] font-semibold mt-0.5">E-Wallet</p>
                </div>
              </div>
            )}
          </div>
          <div className="bg-white px-8 py-4">
            {isLoading ? <DesktopTodaySkeleton /> : (
              <div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div className="rounded-2xl bg-gray-50 border border-gray-100 p-3">
                    <p className="text-xs text-muted-foreground flex items-center gap-1"><Receipt className="h-3 w-3" /> Gross Sales</p>
                    <p className="text-xl font-black text-blue-600">₱{today.gross.toFixed(2)}</p>
                    <p className="text-xs text-muted-foreground">{today.txCount} transaction{today.txCount !== 1 ? "s" : ""}</p>
                  </div>
                  <div className="rounded-2xl bg-gray-50 border border-gray-100 p-3">
                    <p className="text-xs text-muted-foreground flex items-center gap-1"><TrendingUp className="h-3 w-3" /> Sales Net Profit</p>
                    <p className="text-xl font-black text-green-600">₱{today.profit.toFixed(2)}</p>
                    <p className="text-xs text-muted-foreground">{today.itemsSold} item{today.itemsSold !== 1 ? "s" : ""} sold</p>
                  </div>
                  <div className="rounded-2xl bg-gray-50 border border-gray-100 p-3">
                    <p className="text-xs text-muted-foreground flex items-center gap-1"><Wallet className="h-3 w-3" /> E-Wallet</p>
                    <p className="text-xl font-black text-violet-600">₱{today.eGross.toFixed(2)}</p>
                    <p className="text-xs text-muted-foreground">Commission: ₱{today.eProfit.toFixed(2)}</p>
                  </div>
                  <div className="rounded-2xl bg-gray-50 border border-gray-100 p-3">
                    <p className="text-xs text-muted-foreground flex items-center gap-1"><CircleDollarSign className="h-3 w-3" /> Today's Net Profit</p>
                    <p className="text-xl font-black text-orange-600">₱{(today.profit + today.eProfit).toFixed(2)}</p>
                    <p className="text-xs text-muted-foreground">Sales profit + E-Wallet comm.</p>
                  </div>
                  <div className="rounded-2xl bg-amber-50 border border-amber-100 p-3">
                    <p className="text-xs text-muted-foreground flex items-center gap-1"><Cigarette className="h-3 w-3 text-amber-600" /> Tobacco (incl. in totals)</p>
                    <p className="text-xl font-black text-amber-600">₱{today.tobaccoGross.toFixed(2)}</p>
                    <p className="text-xs text-green-600 font-semibold">Net: ₱{today.tobaccoProfit.toFixed(2)}</p>
                  </div>
                </div>
                {today.topItems.length > 0 && (
                  <div className="mt-3">
                    <p className="text-xs font-semibold text-muted-foreground mb-2">Top Selling Today</p>
                    <div className="flex flex-wrap gap-2">
                      {today.topItems.map((item, i) => (
                        <Badge key={i} variant="secondary" className="text-xs">
                          {item.name} × {item.qty}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                {today.txCount === 0 && (
                  <p className="text-center text-sm text-muted-foreground py-4">No sales recorded today yet.</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Summary Cards */}
        {isLoading ? <DesktopStatCardsSkeleton /> : <div className="mb-4 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div className="bg-white rounded-2xl border border-green-100 p-4 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-1.5 bg-green-500 rounded-xl"><BadgeDollarSign className="h-3.5 w-3.5 text-white" /></div>
              <p className="text-xs font-semibold text-muted-foreground">Total Gross Revenue</p>
            </div>
            <div className="text-xl font-black text-green-600">₱{stats.totalRevenue.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground mt-0.5">All Sales + E-Wallet</p>
          </div>
          <div className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-1.5 bg-emerald-500 rounded-xl"><TrendingUp className="h-3.5 w-3.5 text-white" /></div>
              <p className="text-xs font-semibold text-muted-foreground">Overall Net Profit</p>
            </div>
            <div className="text-xl font-black text-emerald-600">₱{stats.totalProfit.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground mt-0.5">After COGS + E-Wallet comm.</p>
          </div>
          <div className="bg-white rounded-2xl border border-blue-100 p-4 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-1.5 bg-blue-500 rounded-xl"><ShoppingCart className="h-3.5 w-3.5 text-white" /></div>
              <p className="text-xs font-semibold text-muted-foreground">Sales of Goods ({stats.totalSales})</p>
            </div>
            <div className="text-xl font-black text-blue-600">₱{stats.salesRevenue.toFixed(2)}</div>
            <p className="text-xs text-green-600 font-semibold mt-0.5">Profit: ₱{stats.salesProfit.toFixed(2)}</p>
          </div>
          <div className="bg-white rounded-2xl border border-violet-100 p-4 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-1.5 bg-violet-500 rounded-xl"><Wallet className="h-3.5 w-3.5 text-white" /></div>
              <p className="text-xs font-semibold text-muted-foreground">E-Wallet ({stats.totalEWalletTransactions})</p>
            </div>
            <div className="text-xl font-black text-violet-600">₱{stats.ewalletRevenue.toFixed(2)}</div>
            <p className="text-xs text-green-600 font-semibold mt-0.5">Commission: ₱{stats.ewalletProfit.toFixed(2)}</p>
          </div>
        </div>}

        {/* Profit Chart */}
        <div className="mb-4 bg-white rounded-3xl border border-border/40 shadow-sm p-5">
          <p className="text-sm font-black text-foreground mb-0.5">Profit Tracker</p>
          <p className="text-xs text-muted-foreground mb-3">Daily profit breakdown from sales and e-wallet transactions</p>
          <ProfitChart sales={sales} ewalletTransactions={ewalletTransactions} isLoading={isLoading} tobaccoProductIds={tobaccoIdsFromApi.size > 0 ? tobaccoIdsFromApi : tobaccoProductIds} />
        </div>

        {/* Detailed Reports */}
        <Tabs defaultValue="sales" className="space-y-4">
          <TabsList>
            <TabsTrigger value="sales" className="gap-2 data-[state=active]:bg-green-500 data-[state=active]:text-white">
              <ShoppingCart className="h-4 w-4" /> Sales ({sales.length})
            </TabsTrigger>
            <TabsTrigger value="products" className="gap-2 data-[state=active]:bg-orange-500 data-[state=active]:text-white">
              <Package className="h-4 w-4" /> Products Sold
            </TabsTrigger>
            <TabsTrigger value="ewallet" className="gap-2 data-[state=active]:bg-blue-500 data-[state=active]:text-white">
              <Wallet className="h-4 w-4" /> E-Wallet
            </TabsTrigger>
            <TabsTrigger value="tobacco" className="gap-2 data-[state=active]:bg-amber-500 data-[state=active]:text-white">
              <Cigarette className="h-4 w-4" /> Tobacco
            </TabsTrigger>
          </TabsList>
          <TabsContent value="sales">
            <SalesReport sales={sales} isLoading={isLoading} onRefresh={loadData} onVoid={handleVoidLocal} />
          </TabsContent>
          <TabsContent value="products">
            <ProductBreakdown sales={sales} isLoading={isLoading} />
          </TabsContent>
          <TabsContent value="ewallet">
            <EWalletReport transactions={ewalletTransactions} isLoading={isLoading} />
          </TabsContent>
          <TabsContent value="tobacco" forceMount>
            <TobaccoReport dateRange={dateRange} isLoading={isLoading} />
          </TabsContent>
        </Tabs>
      </div>
    </MobileAppShell>
  )
}
