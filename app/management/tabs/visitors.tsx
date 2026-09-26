"use client"

import { useState, useEffect } from "react"
import { RefreshCw, Globe } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts"
import type { SiteVisit } from "@/lib/firebase/types"

const CHART_COLORS = ["#EFBF04","#3b82f6","#22c55e","#f97316","#a855f7","#ec4899","#14b8a6","#6366f1","#84cc16","#f43f5e"]
const PER_PAGE = 25

function countryFlag(code: string) {
  if (!code || code.length !== 2) return "🌐"
  return String.fromCodePoint(...[...code.toUpperCase()].map(c => c.charCodeAt(0) + 127397))
}

interface Props {
  visits: SiteVisit[]
  onRefresh: () => void
}

export function VisitorsTab({ visits, onRefresh }: Props) {
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (visits.length === 0) {
      setLoading(true)
      onRefresh()
      setLoading(false)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setPage(1) }, [visits.length])

  const today = new Date(); today.setHours(0, 0, 0, 0)
  const todayVisits = visits.filter(v => { const d = v.createdAt?.toDate?.(); return d && d >= today })
  const uniqueIPs = new Set(visits.map(v => v.ip)).size
  const uniqueCountries = new Set(visits.map(v => v.country)).size
  const pwaVisits = visits.filter(v => v.isPWA).length

  const countryMap = new Map<string, { country: string; code: string; count: number }>()
  visits.forEach(v => {
    const ex = countryMap.get(v.country)
    if (ex) ex.count++
    else countryMap.set(v.country, { country: v.country, code: v.countryCode, count: 1 })
  })
  const countryData = Array.from(countryMap.values()).sort((a, b) => b.count - a.count)

  const pageMap = new Map<string, number>()
  visits.forEach(v => pageMap.set(v.page, (pageMap.get(v.page) || 0) + 1))
  const pageData = Array.from(pageMap.entries()).map(([page, count]) => ({ page, count })).sort((a, b) => b.count - a.count).slice(0, 10)

  const fmtDate = (v: SiteVisit) => {
    const d = v.createdAt?.toDate?.()
    return d ? d.toLocaleString("en-PH", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"
  }

  const totalPages = Math.ceil(visits.length / PER_PAGE)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Site Visitors</h2>
          <p className="text-sm text-slate-500">{visits.length} total visits recorded</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => { setLoading(true); onRefresh(); setLoading(false) }} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: "Total Visits", value: visits.length, color: "text-blue-600" },
          { label: "Today", value: todayVisits.length, color: "text-green-600" },
          { label: "Unique IPs", value: uniqueIPs, color: "text-purple-600" },
          { label: "Countries", value: uniqueCountries, color: "text-amber-600" },
          { label: "PWA Visits", value: pwaVisits, color: "text-pink-600" },
        ].map(s => (
          <Card key={s.label}>
            <CardContent className="p-5">
              <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
              <p className="text-xs text-slate-500 mt-0.5">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {/* Country chart */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-slate-700 flex items-center gap-2">
              <Globe className="h-4 w-4" /> Visits by Country
            </CardTitle>
          </CardHeader>
          <CardContent>
            {countryData.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-8">No data yet</p>
            ) : (
              <ResponsiveContainer width="100%" height={Math.max(180, countryData.length * 32)}>
                <BarChart data={countryData} layout="vertical" margin={{ left: 0, right: 16 }}>
                  <XAxis type="number" fontSize={11} />
                  <YAxis type="category" dataKey="country" width={110} fontSize={11} tick={{ fill: "#64748b" }} />
                  <Tooltip formatter={(v: number) => [`${v} visits`, "Visits"]} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                    {countryData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Top pages */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-slate-700">Top Pages</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {pageData.map(p => {
                const pct = visits.length > 0 ? (p.count / visits.length) * 100 : 0
                return (
                  <div key={p.page} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-mono text-slate-700 truncate mr-2">{p.page}</span>
                      <span className="text-slate-500 shrink-0">{p.count} ({pct.toFixed(1)}%)</span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
              {pageData.length === 0 && <p className="text-sm text-slate-400 text-center py-4">No data</p>}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent visitors table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-slate-700">Recent Visitors</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-slate-400">
                  <th className="pb-2 pr-3 font-medium">Time</th>
                  <th className="pb-2 pr-3 font-medium">IP</th>
                  <th className="pb-2 pr-3 font-medium">Country</th>
                  <th className="pb-2 pr-3 font-medium">City</th>
                  <th className="pb-2 pr-3 font-medium">Page</th>
                  <th className="pb-2 font-medium">Type</th>
                </tr>
              </thead>
              <tbody>
                {visits.slice((page - 1) * PER_PAGE, page * PER_PAGE).map(v => (
                  <tr key={v.id} className="border-b last:border-0 hover:bg-slate-50">
                    <td className="py-2 pr-3 whitespace-nowrap text-slate-600">{fmtDate(v)}</td>
                    <td className="py-2 pr-3 font-mono text-slate-500">{v.ip}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{countryFlag(v.countryCode)} {v.country}</td>
                    <td className="py-2 pr-3 text-slate-600">{v.city}</td>
                    <td className="py-2 pr-3 font-mono text-slate-600">{v.page}</td>
                    <td className="py-2">
                      {v.isPWA
                        ? <span className="text-pink-600 font-medium">PWA</span>
                        : <span className="text-slate-400">Web</span>}
                    </td>
                  </tr>
                ))}
                {visits.length === 0 && (
                  <tr><td colSpan={6} className="text-center py-10 text-slate-400">No visitors recorded yet</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <p className="text-xs text-slate-400">
                {(page - 1) * PER_PAGE + 1}–{Math.min(page * PER_PAGE, visits.length)} of {visits.length}
              </p>
              <div className="flex gap-1">
                <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(1)}>«</Button>
                <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>‹</Button>
                <span className="text-xs px-3 py-1.5 border rounded-md bg-white">{page}/{totalPages}</span>
                <Button variant="outline" size="sm" disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>›</Button>
                <Button variant="outline" size="sm" disabled={page === totalPages} onClick={() => setPage(totalPages)}>»</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
