"use client"

import { useState, useEffect, useRef } from "react"
import { Cigarette, TrendingUp, Package, DollarSign, Loader2 } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getStoreId } from "@/lib/store-id"
import { toPHDateString } from "@/lib/ph-time"

interface TobaccoRow {
  productId: string
  productName: string
  category: string
  value: number
}

interface CostRow extends TobaccoRow {
  stock: number
  cost: number
}

interface DailyRow {
  date: string
  gross: number
  net: number
  qtySold: number
}

interface TobaccoData {
  grossIncome: TobaccoRow[]
  netIncome: TobaccoRow[]
  quantitiesSold: TobaccoRow[]
  costCapital: CostRow[]
  daily: DailyRow[]
  totals: { gross: number; net: number; qtySold: number; stockValue: number }
  today: { gross: number; net: number; qtySold: number }
}

interface Props {
  dateRange?: { from: Date; to: Date }
  isLoading?: boolean
}

// ── Module-level cache — survives React unmount/remount and page navigation ──
// Key = storeId + date range string so switching ranges doesn't show stale data
let _cache: Record<string, TobaccoData> = {}

function cacheKey(storeId: string, dateRange?: { from: Date; to: Date }): string {
  if (!dateRange) return storeId
  // Use PH date string so the key matches what the API actually queries
  return `${storeId}_${toPHDateString(dateRange.from)}_${toPHDateString(dateRange.to)}`
}

function fmt(n: number) {
  return n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function ReportTable({ rows, valueLabel, valuePrefix = "₱", emptyMsg }: {
  rows: { productName: string; category: string; value: number }[]
  valueLabel: string
  valuePrefix?: string
  emptyMsg: string
}) {
  if (rows.length === 0) return (
    <div className="flex flex-col items-center justify-center py-10">
      <Cigarette className="h-8 w-8 text-muted-foreground/30 mb-2" />
      <p className="text-sm text-muted-foreground">{emptyMsg}</p>
    </div>
  )
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            <th className="text-left py-2 pr-3 font-medium">Product</th>
            <th className="text-left py-2 pr-3 font-medium hidden sm:table-cell">Category</th>
            <th className="text-right py-2 font-medium">{valueLabel}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
              <td className="py-2 pr-3 font-medium text-[13px]">{r.productName}</td>
              <td className="py-2 pr-3 text-[12px] text-muted-foreground hidden sm:table-cell">{r.category || "—"}</td>
              <td className="py-2 text-right font-semibold text-[13px]">
                {valuePrefix}{valuePrefix === "₱" ? fmt(r.value) : r.value.toLocaleString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CostCapitalTable({ rows }: { rows: CostRow[] }) {
  if (rows.length === 0) return (
    <div className="flex flex-col items-center justify-center py-10">
      <Cigarette className="h-8 w-8 text-muted-foreground/30 mb-2" />
      <p className="text-sm text-muted-foreground">No tobacco products found</p>
    </div>
  )
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            <th className="text-left py-2 pr-3 font-medium">Product</th>
            <th className="text-right py-2 pr-3 font-medium">Stock</th>
            <th className="text-right py-2 pr-3 font-medium hidden sm:table-cell">Unit Cost</th>
            <th className="text-right py-2 font-medium">Capital Value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
              <td className="py-2 pr-3 font-medium text-[13px]">{r.productName}</td>
              <td className="py-2 pr-3 text-right text-[13px]">{r.stock}</td>
              <td className="py-2 pr-3 text-right text-[12px] text-muted-foreground hidden sm:table-cell">₱{fmt(r.cost)}</td>
              <td className="py-2 text-right font-semibold text-[13px]">₱{fmt(r.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function TobaccoReport({ dateRange, isLoading: parentLoading }: Props) {
  const storeId = getStoreId()
  const key = cacheKey(storeId, dateRange)

  // Seed state from module-level cache immediately — no zeros on remount/refresh
  const [data, setData] = useState<TobaccoData | null>(() => _cache[key] ?? null)
  const [fetching, setFetching] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!storeId) return

    const currentKey = cacheKey(storeId, dateRange)

    // Show cached data for this range immediately while re-fetching in background
    if (_cache[currentKey]) {
      setData(_cache[currentKey])
    }

    // Cancel any in-flight request for a previous range
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setFetching(true)

    const params = new URLSearchParams({ storeId })
    // Always send PH date strings so the API date filter aligns with Manila timezone
    if (dateRange?.from) params.set("from", toPHDateString(dateRange.from))
    if (dateRange?.to)   params.set("to",   toPHDateString(dateRange.to))

    fetch(`/api/reports/tobacco?${params}`, { signal: controller.signal })
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then(({ data: fresh }) => {
        if (!fresh) return
        _cache[currentKey] = fresh   // persist in module cache
        setData(fresh)
      })
      .catch(err => {
        if (err.name !== "AbortError") console.error("[TobaccoReport]", err)
      })
      .finally(() => setFetching(false))

    return () => { controller.abort() }
  }, [storeId, dateRange])

  // Show spinner only when there is truly no data at all yet (first ever load)
  if ((fetching || parentLoading) && !data) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const totals = data?.totals ?? { gross: 0, net: 0, qtySold: 0, stockValue: 0 }
  const today  = data?.today  ?? { gross: 0, net: 0, qtySold: 0 }

  return (
    <div className="space-y-4">
      {/* Period summary cards */}
      <div>
        <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">
          Selected Period — Tobacco Only
          {fetching && <span className="ml-2 text-[10px] normal-case font-normal opacity-60">refreshing…</span>}
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border bg-card p-3">
            <p className="text-[11px] text-muted-foreground flex items-center gap-1 mb-1">
              <DollarSign className="h-3 w-3" /> Gross Revenue
            </p>
            <p className="text-[15px] font-bold text-amber-600">₱{fmt(totals.gross)}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">Collected from customers</p>
          </div>
          <div className="rounded-xl border bg-card p-3">
            <p className="text-[11px] text-muted-foreground flex items-center gap-1 mb-1">
              <TrendingUp className="h-3 w-3" /> Net Profit
            </p>
            <p className="text-[15px] font-bold text-green-600">₱{fmt(totals.net)}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">After cost of goods</p>
          </div>
          <div className="rounded-xl border bg-card p-3">
            <p className="text-[11px] text-muted-foreground flex items-center gap-1 mb-1">
              <Cigarette className="h-3 w-3" /> Sticks Sold
            </p>
            <p className="text-[15px] font-bold text-blue-600">{totals.qtySold.toLocaleString()}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">Total units sold</p>
          </div>
          <div className="rounded-xl border bg-card p-3">
            <p className="text-[11px] text-muted-foreground flex items-center gap-1 mb-1">
              <Package className="h-3 w-3" /> Stock Capital
            </p>
            <p className="text-[15px] font-bold text-orange-600">₱{fmt(totals.stockValue)}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">Current stock value</p>
          </div>
        </div>
      </div>

      <Tabs defaultValue="gross">
        <TabsList className="w-full grid grid-cols-5 h-9">
          <TabsTrigger value="daily"   className="text-[11px]">Daily</TabsTrigger>
          <TabsTrigger value="gross"   className="text-[11px]">Gross</TabsTrigger>
          <TabsTrigger value="net"     className="text-[11px]">Net</TabsTrigger>
          <TabsTrigger value="qty"     className="text-[11px]">Qty</TabsTrigger>
          <TabsTrigger value="capital" className="text-[11px]">Capital</TabsTrigger>
        </TabsList>

        <TabsContent value="daily" className="mt-3">
          <p className="text-xs text-muted-foreground mb-2">Daily tobacco sales grouped by PH date (resets at 12:00 AM Manila)</p>
          {(data?.daily ?? []).length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10">
              <Cigarette className="h-8 w-8 text-muted-foreground/30 mb-2" />
              <p className="text-sm text-muted-foreground">No tobacco sales in selected period</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="text-left py-2 pr-3 font-medium">Date</th>
                    <th className="text-right py-2 pr-3 font-medium">Gross</th>
                    <th className="text-right py-2 pr-3 font-medium">Net Profit</th>
                    <th className="text-right py-2 font-medium">Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.daily ?? []).map((r, i) => (
                    <tr key={i} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                      <td className="py-2 pr-3 font-medium text-[13px]">{r.date}</td>
                      <td className="py-2 pr-3 text-right text-[13px] text-amber-600 font-semibold">₱{fmt(r.gross)}</td>
                      <td className="py-2 pr-3 text-right text-[13px] text-green-600 font-semibold">₱{fmt(r.net)}</td>
                      <td className="py-2 text-right text-[13px]">{r.qtySold.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>

        <TabsContent value="gross" className="mt-3">
          <p className="text-xs text-muted-foreground mb-2">Gross income per tobacco product</p>
          <ReportTable rows={data?.grossIncome ?? []} valueLabel="Gross (₱)" emptyMsg="No tobacco sales in selected period" />
        </TabsContent>
        <TabsContent value="net" className="mt-3">
          <p className="text-xs text-muted-foreground mb-2">Net income (after cost) per product</p>
          <ReportTable rows={data?.netIncome ?? []} valueLabel="Net (₱)" emptyMsg="No tobacco sales in selected period" />
        </TabsContent>
        <TabsContent value="qty" className="mt-3">
          <p className="text-xs text-muted-foreground mb-2">Units sold per tobacco product</p>
          <ReportTable rows={data?.quantitiesSold ?? []} valueLabel="Qty Sold" valuePrefix="" emptyMsg="No tobacco sales in selected period" />
        </TabsContent>
        <TabsContent value="capital" className="mt-3">
          <p className="text-xs text-muted-foreground mb-2">Current stock × cost price</p>
          <CostCapitalTable rows={data?.costCapital ?? []} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
