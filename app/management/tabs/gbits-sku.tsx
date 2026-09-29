"use client"

import { useState, useEffect } from "react"
import { RefreshCw, CheckCircle, XCircle, Wifi, WifiOff, Clock, Package } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"

interface SyncRecord {
  count: number
  refreshedAt: string
  prevCount?: number
}

const STORAGE_KEY = "gbits_sku_sync_history"

function loadHistory(): SyncRecord[] {
  if (typeof window === "undefined") return []
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]")
  } catch { return [] }
}

function saveHistory(records: SyncRecord[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(0, 20)))
}

export function GbitsSkuTab() {
  const { toast } = useToast()
  const [syncing, setSyncing] = useState(false)
  const [history, setHistory] = useState<SyncRecord[]>([])
  const [lastSync, setLastSync] = useState<SyncRecord | null>(null)

  useEffect(() => {
    const h = loadHistory()
    setHistory(h)
    if (h.length > 0) setLastSync(h[0])
  }, [])

  const runSync = async () => {
    setSyncing(true)
    try {
      const adminPin = process.env.NEXT_PUBLIC_ADMIN_PIN ?? ""
      const res = await fetch("/api/cron/eload-sku", {
        method: "POST",
        headers: { "x-cron-secret": adminPin },
      })
      const data = await res.json()

      if (!res.ok || !data.ok) throw new Error(data.error || "Sync failed")

      const record: SyncRecord = {
        count: data.count,
        refreshedAt: data.refreshedAt,
        prevCount: lastSync?.count,
      }

      const updated = [record, ...history]
      setHistory(updated)
      setLastSync(record)
      saveHistory(updated)

      const diff = lastSync ? data.count - lastSync.count : null
      const diffText = diff === null ? "" : diff > 0 ? ` (+${diff} new)` : diff < 0 ? ` (${diff} removed)` : " (no change)"

      toast({
        title: "GBits SKU Sync Complete",
        description: `${data.count} active SKUs loaded${diffText}`,
      })
    } catch (err: any) {
      toast({ title: "Sync Failed", description: err.message, variant: "destructive" })
    } finally {
      setSyncing(false)
    }
  }

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString("en-PH", {
      month: "short", day: "numeric", year: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: true,
    })

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Header card */}
      <div className="rounded-xl border bg-white p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0">
            <Wifi className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="font-semibold text-slate-900">GBits E-Load SKU Sync</p>
            <p className="text-xs text-slate-500">Fetch latest available / unavailable / decommissioned SKUs from GBits API</p>
          </div>
        </div>

        {/* Last sync status */}
        {lastSync ? (
          <div className="rounded-lg bg-green-50 border border-green-200 p-3 flex items-center gap-3">
            <CheckCircle className="h-4 w-4 text-green-600 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-green-800">Last sync successful</p>
              <p className="text-xs text-green-600">{fmt(lastSync.refreshedAt)}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-lg font-black text-green-700">{lastSync.count}</p>
              <p className="text-[10px] text-green-600">active SKUs</p>
            </div>
          </div>
        ) : (
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex items-center gap-3">
            <WifiOff className="h-4 w-4 text-slate-400 shrink-0" />
            <p className="text-sm text-slate-500">No sync run yet this session</p>
          </div>
        )}

        <Button
          onClick={runSync}
          disabled={syncing}
          className="w-full bg-indigo-600 hover:bg-indigo-700 text-white h-11 font-semibold gap-2"
        >
          <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
          {syncing ? "Syncing SKUs from GBits…" : "Sync SKUs Now"}
        </Button>

        <p className="text-[11px] text-slate-400 text-center">
          This fetches all active SKUs (skuStatus=true) from GBits and updates the in-memory cache immediately.
          Inactive / decommissioned SKUs are automatically excluded.
        </p>
      </div>

      {/* Sync history */}
      {history.length > 0 && (
        <div className="rounded-xl border bg-white overflow-hidden">
          <div className="px-4 py-3 border-b bg-slate-50 flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-400" />
            <p className="text-sm font-semibold text-slate-700">Sync History</p>
            <span className="ml-auto text-xs text-slate-400">last {history.length} runs</span>
          </div>
          <div className="divide-y">
            {history.map((r, i) => {
              const diff = r.prevCount != null ? r.count - r.prevCount : null
              return (
                <div key={i} className="flex items-center gap-3 px-4 py-3">
                  <Package className="h-4 w-4 text-indigo-400 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-800">{r.count} active SKUs</p>
                    <p className="text-xs text-slate-400">{fmt(r.refreshedAt)}</p>
                  </div>
                  {diff !== null && (
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                      diff > 0 ? "bg-green-100 text-green-700" :
                      diff < 0 ? "bg-red-100 text-red-700" :
                      "bg-slate-100 text-slate-500"
                    }`}>
                      {diff > 0 ? `+${diff}` : diff < 0 ? `${diff}` : "no change"}
                    </span>
                  )}
                  {i === 0 && (
                    <span className="text-[10px] bg-indigo-100 text-indigo-700 font-semibold px-2 py-0.5 rounded-full">latest</span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
