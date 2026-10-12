"use client"

import { Button } from "@/components/ui/button"
import { ArrowDownToLine, ArrowUpFromLine, Clock, Signal, Smartphone, Trash2 } from "lucide-react"
import type { EWalletTransaction } from "@/lib/types"
import { useToast } from "@/hooks/use-toast"

interface TransactionHistoryProps {
  transactions: EWalletTransaction[]
  cashinTransactions: any[]
  isLoading: boolean
  onRefresh?: () => void
  hasMore?: boolean
  onLoadMore?: () => void
  isLoadingMore?: boolean
  emptyHint?: string
}

function fmtDate(timestamp: any) {
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp)
  return new Intl.DateTimeFormat("en-PH", {
    month: "short", day: "numeric", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  }).format(date)
}

const TYPE_CONFIG = {
  cashin:  { label: "Cash-In",  icon: ArrowDownToLine,  bg: "bg-blue-100",   iconColor: "text-blue-600",   amountColor: "text-blue-700" },
  cashout: { label: "Cash-Out", icon: ArrowUpFromLine,  bg: "bg-orange-100", iconColor: "text-orange-600", amountColor: "text-orange-700" },
  load:    { label: "E-Load",   icon: Signal,           bg: "bg-violet-100", iconColor: "text-violet-600", amountColor: "text-violet-700" },
}

export function TransactionHistory({
  transactions, cashinTransactions, isLoading, onRefresh,
  hasMore, onLoadMore, isLoadingMore, emptyHint,
}: TransactionHistoryProps) {
  const { toast } = useToast()

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this transaction? This cannot be undone.")) return
    try {
      const res = await fetch(`/api/ewallet-transactions?id=${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Failed")
      toast({ title: "Transaction deleted" })
      onRefresh?.()
    } catch {
      toast({ title: "Failed to delete", variant: "destructive" })
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="flex items-center gap-3 p-3">
            <div className="w-10 h-10 rounded-full bg-muted animate-pulse shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-3 bg-muted rounded animate-pulse w-1/3" />
              <div className="h-3 bg-muted rounded animate-pulse w-1/2" />
            </div>
            <div className="h-4 bg-muted rounded animate-pulse w-16" />
          </div>
        ))}
      </div>
    )
  }

  if (transactions.length === 0 && cashinTransactions.length === 0) {
    return (
      <div className="py-16 text-center">
        <div className="w-16 h-16 rounded-full bg-muted/60 flex items-center justify-center mx-auto mb-3">
          <Clock className="h-7 w-7 text-muted-foreground" />
        </div>
        <p className="text-sm font-medium text-muted-foreground">{emptyHint || "No transactions yet"}</p>
      </div>
    )
  }

  type Row =
    | { kind: "manual"; data: EWalletTransaction; date: Date }
    | { kind: "kiosk";  data: any;                date: Date }

  const rows: Row[] = [
    ...transactions.map(t => ({ kind: "manual" as const, data: t, date: t.createdAt ? new Date(t.createdAt as any) : new Date(0) })),
    ...cashinTransactions.map(t => ({ kind: "kiosk" as const, data: t, date: t.createdAt ? new Date(t.createdAt) : new Date(0) })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime())

  return (
    <div className="divide-y divide-border/40">
      {rows.map(row => {
        if (row.kind === "manual") {
          const t = row.data
          const cfg = TYPE_CONFIG[t.type as keyof typeof TYPE_CONFIG] ?? TYPE_CONFIG.cashin
          const Icon = cfg.icon
          const commission = t.commission ?? Math.abs(t.profit || 0)
          const providerLabel = t.type === "load" ? "E-Load" : t.provider?.toUpperCase()

          return (
            <div key={t.id} className="flex items-center gap-3 py-3.5 px-1 group">
              <div className={`w-10 h-10 rounded-full ${cfg.bg} flex items-center justify-center shrink-0`}>
                <Icon className={`h-4.5 w-4.5 ${cfg.iconColor}`} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className="text-[13px] font-bold text-foreground">{cfg.label}</span>
                  <span className="text-[10px] font-semibold text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full uppercase">{providerLabel}</span>
                </div>
                {(t.customerName || t.customerNumber) && (
                  <p className="text-[12px] text-muted-foreground truncate">
                    {t.customerName}{t.customerName && t.customerNumber ? " · " : ""}{t.customerNumber}
                  </p>
                )}
                <p className="text-[11px] text-muted-foreground/70">{fmtDate(t.createdAt)}</p>
              </div>
              <div className="text-right shrink-0">
                <p className={`text-[14px] font-black ${cfg.amountColor}`}>₱{t.amount.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</p>
                {commission > 0 && (
                  <p className="text-[11px] font-semibold text-green-600">+₱{commission.toFixed(2)}</p>
                )}
              </div>
              <button
                onClick={() => handleDelete(t.id!)}
                className="ml-1 p-1.5 rounded-full bg-red-50 text-red-400 hover:bg-red-100 hover:text-red-600 transition-all shrink-0 md:opacity-0 md:group-hover:opacity-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )
        }

        const k = row.data
        const sellerEarning = k.sellerEarning ?? k.fee ?? 0
        const statusColor =
          k.status === "COMPLETED" ? "text-green-600 bg-green-50" :
          k.status === "PENDING"   ? "text-yellow-600 bg-yellow-50" :
          k.status === "FAILED"    ? "text-red-600 bg-red-50" : "text-gray-500 bg-gray-50"

        return (
          <div key={k.id} className="flex items-center gap-3 py-3.5 px-1">
            <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
              <Smartphone className="h-4.5 w-4.5 text-blue-600" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className="text-[13px] font-bold text-foreground">Kiosk Cash-In</span>
                <span className="text-[10px] font-semibold text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full uppercase">{k.channel}</span>
              </div>
              {(k.accountName || k.accountNumber) && (
                <p className="text-[12px] text-muted-foreground truncate">
                  {k.accountName}{k.accountName && k.accountNumber ? " · " : ""}{k.accountNumber}
                </p>
              )}
              <p className="text-[11px] text-muted-foreground/70">{fmtDate(k.createdAt)}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[14px] font-black text-blue-700">₱{(k.amountInserted ?? k.amount ?? 0).toLocaleString("en-PH", { minimumFractionDigits: 2 })}</p>
              {sellerEarning > 0 && <p className="text-[11px] font-semibold text-green-600">+₱{sellerEarning}</p>}
              <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${statusColor}`}>{k.status}</span>
            </div>
          </div>
        )
      })}

      {hasMore && onLoadMore && (
        <div className="pt-3 pb-1 flex justify-center">
          <Button variant="ghost" size="sm" onClick={onLoadMore} disabled={isLoadingMore}
            className="text-blue-600 hover:text-blue-700 hover:bg-blue-50 text-xs font-semibold">
            {isLoadingMore ? "Loading..." : "Load older transactions"}
          </Button>
        </div>
      )}
    </div>
  )
}
