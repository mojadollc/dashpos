"use client"

import { useEffect, useState, useCallback } from "react"
import { getStoreId } from "@/lib/store-id"

const BACKUP_INTERVAL_DAYS = 5
const STORAGE_KEY = "dashpos_backup_history"
const MAX_HISTORY = 10

interface BackupRecord {
  id: string
  date: string
  inventoryCount: number
  salesCount: number
  filename: string
  sizeKB: number
}

function getHistory(): BackupRecord[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]")
  } catch {
    return []
  }
}

function saveHistory(records: BackupRecord[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(0, MAX_HISTORY)))
}

function getLastBackupDate(): Date | null {
  const history = getHistory()
  if (!history.length) return null
  return new Date(history[0].date)
}

function daysSince(date: Date): number {
  return Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24))
}

export default function BackupPage() {
  const [storeId, setStoreId] = useState<string | null>(null)
  const [history, setHistory] = useState<BackupRecord[]>([])
  const [status, setStatus] = useState("")
  const [loading, setLoading] = useState(false)
  const [nextBackupIn, setNextBackupIn] = useState<number | null>(null)

  useEffect(() => {
    const sid = getStoreId()
    setStoreId(sid || null)
    const h = getHistory()
    setHistory(h)

    if (h.length > 0) {
      const last = new Date(h[0].date)
      const days = daysSince(last)
      const remaining = BACKUP_INTERVAL_DAYS - days
      setNextBackupIn(remaining)

      if (days >= BACKUP_INTERVAL_DAYS) {
        setStatus(`⚠️ Last backup was ${days} days ago. Auto-backup starting…`)
      } else {
        setStatus(`✅ Last backup: ${last.toLocaleDateString("en-PH", { dateStyle: "medium" })} — next in ${remaining} day(s)`)
      }
    } else {
      setStatus("No backups yet. Run your first backup below.")
      setNextBackupIn(null)
    }
  }, [])

  // Auto-trigger if overdue
  useEffect(() => {
    if (nextBackupIn !== null && nextBackupIn <= 0 && storeId && !loading) {
      runBackup(true)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextBackupIn, storeId])

  const runBackup = useCallback(async (isAuto = false) => {
    if (!storeId) {
      setStatus("❌ Store ID not found. Please log in first.")
      return
    }
    setLoading(true)
    setStatus(isAuto ? "🔄 Auto-backup running…" : "🔄 Backup running…")

    try {
      const res = await fetch(`/api/backup?storeId=${storeId}`)
      if (!res.ok) throw new Error(await res.text())
      const data = await res.json()

      const now = new Date()
      const dateStr = now.toISOString().slice(0, 10)
      const filename = `dashpos-backup-${dateStr}.json`
      const json = JSON.stringify(data, null, 2)
      const sizeKB = Math.round(json.length / 1024)

      // Download file
      const blob = new Blob([json], { type: "application/json" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)

      // Save to history
      const record: BackupRecord = {
        id: now.toISOString(),
        date: now.toISOString(),
        inventoryCount: data.inventory.count,
        salesCount: data.sales.count,
        filename,
        sizeKB,
      }
      const updated = [record, ...getHistory()]
      saveHistory(updated)
      setHistory(updated)

      const remaining = BACKUP_INTERVAL_DAYS
      setNextBackupIn(remaining)
      setStatus(`✅ Backup complete — ${data.inventory.count} products, ${data.sales.count} sales (${sizeKB} KB). Next in ${remaining} days.`)
    } catch (err: any) {
      setStatus(`❌ Backup failed: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }, [storeId])

  const clearHistory = () => {
    localStorage.removeItem(STORAGE_KEY)
    setHistory([])
    setNextBackupIn(null)
    setStatus("History cleared.")
  }

  const isOverdue = nextBackupIn !== null && nextBackupIn <= 0

  return (
    <div style={{ fontFamily: "system-ui, sans-serif", padding: 32, maxWidth: 800, margin: "0 auto" }}>
      <h1 style={{ fontSize: 22, fontWeight: 900, marginBottom: 4 }}>🗄️ Backup Center</h1>
      <p style={{ color: "#555", marginBottom: 8, fontSize: 14 }}>
        Auto-backup every {BACKUP_INTERVAL_DAYS} days — inventory + sales report saved locally as JSON.
      </p>

      {/* Status bar */}
      <div style={{
        padding: "12px 16px",
        borderRadius: 8,
        marginBottom: 24,
        fontSize: 14,
        fontWeight: 600,
        background: isOverdue ? "#fef3c7" : "#f0fdf4",
        border: `1px solid ${isOverdue ? "#fbbf24" : "#86efac"}`,
        color: isOverdue ? "#92400e" : "#166534",
      }}>
        {status || "Initializing…"}
      </div>

      {/* Actions */}
      <div style={{ display: "flex", gap: 12, marginBottom: 32, flexWrap: "wrap" }}>
        <button
          onClick={() => runBackup(false)}
          disabled={loading}
          style={{
            padding: "10px 24px", background: loading ? "#9ca3af" : "#111",
            color: "#fff", border: "none", borderRadius: 8,
            cursor: loading ? "not-allowed" : "pointer", fontWeight: 700, fontSize: 14,
          }}
        >
          {loading ? "⏳ Running…" : "⬇ Run Backup Now"}
        </button>
        {history.length > 0 && (
          <button
            onClick={clearHistory}
            style={{
              padding: "10px 24px", background: "transparent",
              color: "#ef4444", border: "1px solid #ef4444", borderRadius: 8,
              cursor: "pointer", fontWeight: 600, fontSize: 14,
            }}
          >
            🗑 Clear History
          </button>
        )}
      </div>

      {/* Schedule info */}
      <div style={{
        padding: "12px 16px", borderRadius: 8, marginBottom: 32,
        background: "#f8fafc", border: "1px solid #e2e8f0", fontSize: 13,
      }}>
        <strong>Schedule:</strong> Every {BACKUP_INTERVAL_DAYS} days &nbsp;|&nbsp;
        <strong>Includes:</strong> Full inventory + all sales + daily summaries &nbsp;|&nbsp;
        <strong>Format:</strong> JSON (local download) &nbsp;|&nbsp;
        <strong>History kept:</strong> Last {MAX_HISTORY} backups
      </div>

      {/* History table */}
      {history.length > 0 && (
        <>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Backup History</h2>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "#f3f4f6" }}>
                {["Date", "Products", "Sales", "Size", "File"].map(h => (
                  <th key={h} style={{ textAlign: "left", padding: "8px 12px", borderBottom: "2px solid #e5e7eb" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {history.map((r, i) => (
                <tr key={r.id} style={{ borderBottom: "1px solid #f3f4f6", background: i === 0 ? "#f0fdf4" : undefined }}>
                  <td style={{ padding: "8px 12px", fontWeight: i === 0 ? 700 : 400 }}>
                    {new Date(r.date).toLocaleDateString("en-PH", { dateStyle: "medium" })}
                    {i === 0 && <span style={{ marginLeft: 6, fontSize: 11, color: "#16a34a", fontWeight: 700 }}>LATEST</span>}
                  </td>
                  <td style={{ padding: "8px 12px" }}>{r.inventoryCount}</td>
                  <td style={{ padding: "8px 12px" }}>{r.salesCount}</td>
                  <td style={{ padding: "8px 12px", color: "#6b7280" }}>{r.sizeKB} KB</td>
                  <td style={{ padding: "8px 12px", color: "#6b7280", fontSize: 12 }}>{r.filename}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {history.length === 0 && (
        <div style={{ textAlign: "center", padding: "48px 0", color: "#9ca3af", fontSize: 14 }}>
          No backup history yet. Run your first backup to get started.
        </div>
      )}
    </div>
  )
}
