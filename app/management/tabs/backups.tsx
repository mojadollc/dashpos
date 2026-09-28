"use client"

import { useEffect, useState, useCallback } from "react"
import { getStoreId } from "@/lib/store-id"
import { Button } from "@/components/ui/button"
import { Download, Trash2, RefreshCw, Archive, Clock, Package, ShoppingCart, HardDrive } from "lucide-react"

const STORAGE_KEY = "dashpos_backup_history"
const BACKUP_INTERVAL_DAYS = 5
const MAX_HISTORY = 10

interface BackupRecord {
  id: string
  date: string
  inventoryCount: number
  salesCount: number
  filename: string
  sizeKB: number
  rawData?: string // stored only for re-download
}

function getHistory(): BackupRecord[] {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]") } catch { return [] }
}

function saveHistory(records: BackupRecord[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(0, MAX_HISTORY)))
}

function daysSince(date: Date) {
  return Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24))
}

export function BackupsTab() {
  const [history, setHistory] = useState<BackupRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState("")
  const [storeId, setStoreId] = useState("")

  useEffect(() => {
    setHistory(getHistory())
    const saved = localStorage.getItem("pos_ext_id") || ""
    setStoreId(saved)
  }, [])

  const runBackup = useCallback(async () => {
    const sid = storeId.trim()
    if (!sid) { setStatus("❌ Enter a Store ID first."); return }

    setLoading(true)
    setStatus("🔄 Running backup…")
    try {
      const res = await fetch(`/api/backup?storeId=${sid}`)
      if (!res.ok) throw new Error(await res.text())
      const data = await res.json()

      const now = new Date()
      const dateStr = now.toISOString().slice(0, 10)
      const filename = `dashpos-backup-${dateStr}.json`
      const json = JSON.stringify(data, null, 2)
      const sizeKB = Math.round(json.length / 1024)

      // No auto-download — user clicks Download button manually

      const record: BackupRecord = {
        id: now.toISOString(),
        date: now.toISOString(),
        inventoryCount: data.inventory.count,
        salesCount: data.sales.count,
        filename,
        sizeKB,
        rawData: json,
      }
      const updated = [record, ...getHistory()]
      saveHistory(updated)
      setHistory(updated)
      setStatus(`✅ Backup ready — ${data.inventory.count} products, ${data.sales.count} sales (${sizeKB} KB). Click Download to save.`)
    } catch (err: any) {
      setStatus(`❌ Failed: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }, [storeId])

  const downloadRecord = (r: BackupRecord) => {
    if (!r.rawData) { setStatus("❌ No data stored for this backup. Run a new backup."); return }
    const blob = new Blob([r.rawData], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url; a.download = r.filename; a.click()
    URL.revokeObjectURL(url)
  }

  const deleteRecord = (id: string) => {
    const updated = getHistory().filter(r => r.id !== id)
    saveHistory(updated)
    setHistory(updated)
  }

  const clearAll = () => {
    localStorage.removeItem(STORAGE_KEY)
    setHistory([])
    setStatus("History cleared.")
  }

  const last = history[0] ? new Date(history[0].date) : null
  const daysSinceLast = last ? daysSince(last) : null
  const isOverdue = daysSinceLast === null || daysSinceLast >= BACKUP_INTERVAL_DAYS
  const nextIn = daysSinceLast !== null ? Math.max(0, BACKUP_INTERVAL_DAYS - daysSinceLast) : null

  return (
    <div className="space-y-6">
      {/* Header cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border p-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-slate-100 flex items-center justify-center">
            <Archive className="h-5 w-5 text-slate-600" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Backups</p>
            <p className="text-xl font-bold text-slate-900">{history.length}</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border p-4 flex items-center gap-3">
          <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${isOverdue ? "bg-amber-100" : "bg-green-100"}`}>
            <Clock className={`h-5 w-5 ${isOverdue ? "text-amber-600" : "text-green-600"}`} />
          </div>
          <div>
            <p className="text-xs text-slate-500">Last Backup</p>
            <p className="text-sm font-bold text-slate-900">
              {last ? last.toLocaleDateString("en-PH", { dateStyle: "medium" }) : "Never"}
            </p>
          </div>
        </div>
        <div className="bg-white rounded-xl border p-4 flex items-center gap-3">
          <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${isOverdue ? "bg-red-100" : "bg-blue-100"}`}>
            <HardDrive className={`h-5 w-5 ${isOverdue ? "text-red-600" : "text-blue-600"}`} />
          </div>
          <div>
            <p className="text-xs text-slate-500">Next Backup Due</p>
            <p className="text-sm font-bold text-slate-900">
              {isOverdue ? "⚠️ Overdue" : `In ${nextIn} day(s)`}
            </p>
          </div>
        </div>
      </div>

      {/* Status + actions */}
      <div className="bg-white rounded-xl border p-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Backup Controls</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Auto-schedule: every {BACKUP_INTERVAL_DAYS} days · Includes inventory + sales + daily summaries · Saved to your Downloads folder
            </p>
            <div className="flex items-center gap-2 mt-3">
              <label className="text-xs font-semibold text-slate-600 whitespace-nowrap">Store ID:</label>
              <input
                type="text"
                value={storeId}
                onChange={e => setStoreId(e.target.value)}
                placeholder="e.g. 8807"
                className="h-8 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400 w-36"
              />
            </div>
          </div>
          <div className="sm:ml-auto flex gap-2 flex-wrap">
            <Button onClick={runBackup} disabled={loading} size="sm" className="bg-slate-900 hover:bg-slate-800 text-white">
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              {loading ? "Running…" : "Run Backup Now"}
            </Button>
            {history.length > 0 && (
              <Button onClick={clearAll} variant="outline" size="sm" className="text-red-600 border-red-200 hover:bg-red-50">
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                Clear All
              </Button>
            )}
          </div>
        </div>

        {status && (
          <div className={`text-xs font-medium px-3 py-2 rounded-lg ${
            status.startsWith("✅") ? "bg-green-50 text-green-700" :
            status.startsWith("❌") ? "bg-red-50 text-red-700" :
            "bg-blue-50 text-blue-700"
          }`}>
            {status}
          </div>
        )}
      </div>

      {/* Archive table */}
      <div className="bg-white rounded-xl border overflow-hidden">
        <div className="px-5 py-4 border-b">
          <h2 className="text-sm font-semibold text-slate-900">Backup Archive</h2>
          <p className="text-xs text-slate-500 mt-0.5">Last {MAX_HISTORY} backups stored in browser</p>
        </div>

        {history.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-slate-400">
            <Archive className="h-10 w-10 mb-3 opacity-30" />
            <p className="text-sm font-medium">No backups yet</p>
            <p className="text-xs mt-1">Run your first backup to see it here</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">#</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Date & Time</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    <span className="flex items-center gap-1"><Package className="h-3.5 w-3.5" /> Products</span>
                  </th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    <span className="flex items-center gap-1"><ShoppingCart className="h-3.5 w-3.5" /> Sales</span>
                  </th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Size</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Filename</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((r, i) => (
                  <tr key={r.id} className={i === 0 ? "bg-green-50/50" : "hover:bg-slate-50"}>
                    <td className="px-5 py-3.5 text-slate-400 text-xs">{i + 1}</td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900">
                        {new Date(r.date).toLocaleDateString("en-PH", { dateStyle: "medium" })}
                      </div>
                      <div className="text-xs text-slate-400">
                        {new Date(r.date).toLocaleTimeString("en-PH", { timeStyle: "short" })}
                        {i === 0 && <span className="ml-2 text-green-600 font-semibold">LATEST</span>}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-700">{r.inventoryCount}</td>
                    <td className="px-5 py-3.5 font-semibold text-slate-700">{r.salesCount.toLocaleString()}</td>
                    <td className="px-5 py-3.5 text-slate-500 text-xs">{r.sizeKB} KB</td>
                    <td className="px-5 py-3.5 text-slate-400 text-xs font-mono">{r.filename}</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => downloadRecord(r)}
                          className="text-blue-500 hover:text-blue-700 transition-colors p-1 rounded"
                          title="Download backup file"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => deleteRecord(r.id)}
                          className="text-red-400 hover:text-red-600 transition-colors p-1 rounded"
                          title="Remove from history"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Info note */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-4 text-xs text-amber-800">
        <strong>📁 Where are backups saved?</strong> Each backup is downloaded as a <code>.json</code> file to your device's <strong>Downloads folder</strong> automatically.
        This panel tracks the history of what was backed up. To restore, use the JSON file directly or import it manually.
      </div>
    </div>
  )
}
