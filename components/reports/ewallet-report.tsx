"use client"

import { useMemo } from "react"
import { Badge } from "@/components/ui/badge"
import { Wallet, ArrowDownToLine, ArrowUpFromLine, Signal, TrendingUp, ShoppingCart } from "lucide-react"
import type { EWalletTransaction } from "@/lib/firebase/types"
import { toPHDateString } from "@/lib/ph-time"

interface EWalletReportProps {
  transactions: EWalletTransaction[]
  isLoading: boolean
}

export function EWalletReport({ transactions, isLoading }: EWalletReportProps) {
  const formatDate = (timestamp: any) => {
    const d = new Date(timestamp)
    return new Intl.DateTimeFormat("en-PH", {
      timeZone: "Asia/Manila",
      month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: true,
    }).format(d)
  }

  // Group transactions by PH date for the daily summary
  const { totalGross, totalProfit, totalCommission, dailyGroups } = useMemo(() => {
    let totalGross = 0, totalProfit = 0, totalCommission = 0
    const dayMap = new Map<string, { gross: number; profit: number; commission: number; txns: EWalletTransaction[] }>()

    for (const t of transactions) {
      const phDate = toPHDateString(new Date(t.createdAt as any))
      const ex = dayMap.get(phDate) ?? { gross: 0, profit: 0, commission: 0, txns: [] }
      ex.gross      += t.amount
      ex.profit     += Math.abs(t.profit)
      ex.commission += t.commission
      ex.txns.push(t)
      dayMap.set(phDate, ex)
      totalGross      += t.amount
      totalProfit     += Math.abs(t.profit)
      totalCommission += t.commission
    }

    // Sort days descending (newest first)
    const dailyGroups = Array.from(dayMap.entries())
      .sort(([a], [b]) => b.localeCompare(a))

    return { totalGross, totalProfit, totalCommission, dailyGroups }
  }, [transactions])

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map(i => <div key={i} className="h-16 bg-muted rounded-xl animate-pulse" />)}
      </div>
    )
  }

  if (transactions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Wallet className="h-10 w-10 text-muted-foreground/40 mb-3" />
        <p className="text-sm text-muted-foreground">No e-wallet transactions in selected period</p>
      </div>
    )
  }

  return (
    <>
      {/* Period summary cards */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="rounded-xl bg-blue-50 border border-blue-100 p-3">
          <p className="text-[11px] text-muted-foreground flex items-center gap-1">
            <ShoppingCart className="h-3 w-3" /> Gross Volume
          </p>
          <p className="text-[15px] font-bold text-blue-700">
            ₱{totalGross.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-muted-foreground">{transactions.length} txns</p>
        </div>
        <div className="rounded-xl bg-green-50 border border-green-100 p-3">
          <p className="text-[11px] text-muted-foreground flex items-center gap-1">
            <TrendingUp className="h-3 w-3" /> Net Profit
          </p>
          <p className="text-[15px] font-bold text-green-700">
            ₱{totalProfit.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-muted-foreground">commission earned</p>
        </div>
        <div className="rounded-xl bg-purple-50 border border-purple-100 p-3">
          <p className="text-[11px] text-muted-foreground flex items-center gap-1">
            <Wallet className="h-3 w-3" /> Commission
          </p>
          <p className="text-[15px] font-bold text-purple-700">
            ₱{totalCommission.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-muted-foreground">{dailyGroups.length} day{dailyGroups.length !== 1 ? "s" : ""}</p>
        </div>
      </div>

      {/* Transactions grouped by PH date */}
      <div className="space-y-4">
        {dailyGroups.map(([date, group]) => (
          <div key={date}>
            {/* Day header */}
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-[12px] font-bold text-muted-foreground">{date}</span>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="text-blue-600 font-semibold">₱{group.gross.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</span>
                <span className="text-green-600 font-semibold">+₱{group.profit.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</span>
                <span className="text-muted-foreground">{group.txns.length} txn{group.txns.length !== 1 ? "s" : ""}</span>
              </div>
            </div>

            {/* Transactions for this day */}
            <div className="space-y-2">
              {group.txns.map(txn => {
                const icon = txn.type === "cashin"
                  ? <ArrowDownToLine className="h-4 w-4 text-green-600" />
                  : txn.type === "load"
                  ? <Signal className="h-4 w-4 text-purple-600" />
                  : <ArrowUpFromLine className="h-4 w-4 text-blue-600" />
                const iconBg = txn.type === "cashin" ? "bg-green-100" : txn.type === "load" ? "bg-purple-100" : "bg-blue-100"

                return (
                  <div key={txn.id} className="rounded-xl border bg-card">
                    <div className="flex items-center gap-3 p-3">
                      <div className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${iconBg}`}>
                        {icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-semibold capitalize">{txn.type}</span>
                          <Badge variant="outline" className="text-[10px] h-4 px-1.5 uppercase">{txn.provider}</Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{formatDate(txn.createdAt)}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[15px] font-bold">₱{txn.amount.toFixed(2)}</div>
                        <div className="text-[11px] font-medium text-green-600">+₱{Math.abs(txn.profit).toFixed(2)}</div>
                      </div>
                    </div>
                    <div className="px-3 pb-2.5 space-y-0.5">
                      <div className="flex justify-between text-[12px]">
                        <span className="text-muted-foreground">Commission</span>
                        <span className="font-medium text-green-600">₱{txn.commission.toFixed(2)} ({(txn.commissionRate * 100).toFixed(1)}%)</span>
                      </div>
                      {txn.customerName && (
                        <div className="flex justify-between text-[12px]">
                          <span className="text-muted-foreground">Customer</span>
                          <span className="font-medium truncate ml-4">{txn.customerName}</span>
                        </div>
                      )}
                      {txn.customerNumber && (
                        <div className="flex justify-between text-[12px]">
                          <span className="text-muted-foreground">Number</span>
                          <span className="font-mono text-[11px]">{txn.customerNumber}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-[12px]">
                        <span className="text-muted-foreground">Ref#</span>
                        <span className="font-mono text-[11px] text-muted-foreground">{txn.referenceNumber}</span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between pt-3 mt-3 border-t text-[12px] text-muted-foreground px-1">
        <span>{transactions.length} total txns · {dailyGroups.length} day{dailyGroups.length !== 1 ? "s" : ""}</span>
        <span className="font-semibold text-green-600">Profit: ₱{totalProfit.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</span>
      </div>
    </>
  )
}
