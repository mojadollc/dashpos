"use client"

import { useEffect, useState } from "react"
import { offlineGetProducts } from "@/lib/offline/services"

interface Row { name: string; price: number; cost: number; category: string }

export default function BackupPage() {
  const [rows, setRows] = useState<Row[]>([])
  const [status, setStatus] = useState("Reading from local storage…")

  useEffect(() => {
    offlineGetProducts().then(products => {
      const data = products.map(p => ({
        name: p.name ?? "",
        price: p.price ?? 0,
        cost: p.cost ?? 0,
        category: p.category ?? "",
      }))
      setRows(data)
      setStatus(data.length > 0 ? `✅ ${data.length} products found` : "⚠️ No products found in local storage. Open /inventory first so it loads into the browser cache.")
    }).catch(e => setStatus("Error: " + e.message))
  }, [])

  const downloadCSV = () => {
    const lines = [
      "Name,Price,Cost,Category",
      ...rows.map(r => `"${r.name.replace(/"/g, '""')}",${r.price},${r.cost},"${r.category.replace(/"/g, '""')}"`)
    ]
    const a = document.createElement("a")
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }))
    a.download = `inventory-backup-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
  }

  const downloadJSON = () => {
    const a = document.createElement("a")
    a.href = URL.createObjectURL(new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" }))
    a.download = `inventory-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
  }

  return (
    <div style={{ fontFamily: "monospace", padding: 32, maxWidth: 960, margin: "0 auto" }}>
      <h1 style={{ fontSize: 22, fontWeight: 900, marginBottom: 4 }}>📦 Inventory Backup</h1>
      <p style={{ color: "#555", marginBottom: 24 }}>{status}</p>

      {rows.length > 0 && (
        <>
          <div style={{ display: "flex", gap: 12, marginBottom: 24 }}>
            <button onClick={downloadCSV} style={{ padding: "10px 22px", background: "#111", color: "#fff", border: "none", borderRadius: 8, cursor: "pointer", fontWeight: 700, fontSize: 14 }}>
              ⬇ Download CSV
            </button>
            <button onClick={downloadJSON} style={{ padding: "10px 22px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 8, cursor: "pointer", fontWeight: 700, fontSize: 14 }}>
              ⬇ Download JSON
            </button>
          </div>

          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "#f3f4f6" }}>
                <th style={{ textAlign: "left", padding: "8px 12px", borderBottom: "2px solid #e5e7eb" }}>#</th>
                <th style={{ textAlign: "left", padding: "8px 12px", borderBottom: "2px solid #e5e7eb" }}>Name</th>
                <th style={{ textAlign: "right", padding: "8px 12px", borderBottom: "2px solid #e5e7eb" }}>Price</th>
                <th style={{ textAlign: "right", padding: "8px 12px", borderBottom: "2px solid #e5e7eb" }}>Cost</th>
                <th style={{ textAlign: "left", padding: "8px 12px", borderBottom: "2px solid #e5e7eb" }}>Category</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} style={{ borderBottom: "1px solid #f3f4f6" }}>
                  <td style={{ padding: "6px 12px", color: "#9ca3af" }}>{i + 1}</td>
                  <td style={{ padding: "6px 12px", fontWeight: 600 }}>{r.name}</td>
                  <td style={{ padding: "6px 12px", textAlign: "right" }}>₱{r.price.toFixed(2)}</td>
                  <td style={{ padding: "6px 12px", textAlign: "right", color: "#6b7280" }}>₱{r.cost.toFixed(2)}</td>
                  <td style={{ padding: "6px 12px", color: "#6b7280" }}>{r.category || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}
