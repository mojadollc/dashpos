"use client"

import { useState, useEffect } from "react"
import { Clock, LogIn, LogOut, User, RefreshCw, Calendar, Building2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { useAuth } from "@/hooks/use-auth"
import { MobileAppShell, MobileCard, MobileSectionHeader } from "@/components/mobile-app-shell"

interface Shift {
  id: string
  userId: string
  userName: string
  storeId: string
  mainStoreId: string
  loginAt: string
  logoutAt: string | null
  durationMinutes: number | null
  deviceInfo: string | null
  ipAddress: string | null
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit", hour12: true })
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })
}

function formatDuration(minutes: number | null) {
  if (minutes === null) return "—"
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m}m`
  return `${h}h ${m}m`
}

function todayPH() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }) // YYYY-MM-DD
}

export default function CashierShiftsPage() {
  const { user, can } = useAuth()
  const [shifts, setShifts]   = useState<Shift[]>([])
  const [loading, setLoading] = useState(false)
  const [date, setDate]       = useState(todayPH())

  const load = async () => {
    const mainStoreId = localStorage.getItem("pos_main_ext_id") || localStorage.getItem("pos_ext_id") || ""
    if (!mainStoreId) return
    setLoading(true)
    try {
      const res = await fetch(`/api/cashier-shifts?mainStoreId=${mainStoreId}&date=${date}`)
      const { data } = await res.json()
      setShifts(data ?? [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [date])

  if (!can("subadmin")) {
    return (
      <MobileAppShell title="Cashier Shifts" subtitle="Time tracking">
        <div className="min-h-[60vh] flex items-center justify-center">
          <MobileCard className="p-8 text-center max-w-sm mx-auto">
            <Clock className="h-12 w-12 mx-auto mb-3 opacity-30" />
            <p className="font-semibold">Access Denied</p>
            <p className="text-sm text-muted-foreground mt-1">Only owners and sub-admins can view shift records.</p>
          </MobileCard>
        </div>
      </MobileAppShell>
    )
  }

  // Group shifts by cashier name for summary
  const byUser: Record<string, Shift[]> = {}
  for (const s of shifts) {
    if (!byUser[s.userName]) byUser[s.userName] = []
    byUser[s.userName].push(s)
  }

  const activeShifts = shifts.filter(s => !s.logoutAt)
  const totalMinutes = shifts.filter(s => s.durationMinutes).reduce((sum, s) => sum + (s.durationMinutes ?? 0), 0)

  return (
    <MobileAppShell
      title="Cashier Shifts"
      subtitle="Login & logout time tracking"
      headerAction={
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
          />
          <Button variant="outline" size="sm" onClick={load} disabled={loading} className="h-9">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      }
    >
      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        <MobileCard className="p-3 text-center bg-gradient-to-br from-blue-50 to-cyan-50 border-blue-200">
          <div className="text-2xl font-bold text-blue-600">{shifts.length}</div>
          <div className="text-xs text-muted-foreground mt-0.5">Total Shifts</div>
        </MobileCard>
        <MobileCard className="p-3 text-center bg-gradient-to-br from-green-50 to-emerald-50 border-green-200">
          <div className="text-2xl font-bold text-green-600">{activeShifts.length}</div>
          <div className="text-xs text-muted-foreground mt-0.5">Active Now</div>
        </MobileCard>
        <MobileCard className="p-3 text-center bg-gradient-to-br from-purple-50 to-violet-50 border-purple-200">
          <div className="text-2xl font-bold text-purple-600">{formatDuration(totalMinutes)}</div>
          <div className="text-xs text-muted-foreground mt-0.5">Total Hours</div>
        </MobileCard>
      </div>

      {/* Shift List */}
      <MobileSectionHeader title={`Shifts — ${new Date(date + "T00:00:00").toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric" })}`} />

      {shifts.length === 0 && !loading && (
        <MobileCard className="p-8 text-center">
          <Clock className="h-10 w-10 mx-auto mb-3 opacity-30" />
          <p className="font-medium">No shifts recorded</p>
          <p className="text-sm text-muted-foreground mt-1">No cashier logins found for this date.</p>
        </MobileCard>
      )}

      <div className="space-y-3">
        {shifts.map(shift => (
          <MobileCard key={shift.id} className="p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary/20 to-primary/10 text-base font-bold text-primary">
                {shift.userName.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <p className="font-semibold text-sm">{shift.userName}</p>
                  {!shift.logoutAt && (
                    <Badge className="text-[10px] px-1.5 py-0 bg-green-100 text-green-700 border-green-200">
                      Active
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                  <span className="flex items-center gap-1">
                    <LogIn className="h-3 w-3 text-green-600" />
                    {formatTime(shift.loginAt)}
                  </span>
                  {shift.logoutAt ? (
                    <span className="flex items-center gap-1">
                      <LogOut className="h-3 w-3 text-red-500" />
                      {formatTime(shift.logoutAt)}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-green-600">
                      <LogOut className="h-3 w-3" />
                      Still logged in
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {shift.logoutAt ? formatDuration(shift.durationMinutes) : `${Math.round((Date.now() - new Date(shift.loginAt).getTime()) / 60000)}m (ongoing)`}
                  </span>
                </div>
                {shift.storeId !== shift.mainStoreId && (
                  <div className="flex items-center gap-1 mt-1 text-[11px] text-blue-600">
                    <Building2 className="h-3 w-3" />
                    Branch: {shift.storeId}
                  </div>
                )}
              </div>
            </div>
          </MobileCard>
        ))}
      </div>

      {/* Per-cashier summary */}
      {Object.keys(byUser).length > 1 && (
        <>
          <MobileSectionHeader title="Summary by Cashier" className="mt-6" />
          <div className="space-y-2">
            {Object.entries(byUser).map(([name, userShifts]) => {
              const total = userShifts.reduce((s, sh) => s + (sh.durationMinutes ?? 0), 0)
              const active = userShifts.some(s => !s.logoutAt)
              return (
                <MobileCard key={name} className="p-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center text-sm font-bold">
                      {name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-medium">{name}</p>
                      <p className="text-xs text-muted-foreground">{userShifts.length} shift{userShifts.length > 1 ? "s" : ""}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold">{formatDuration(total)}</p>
                    {active && <p className="text-[10px] text-green-600">Active now</p>}
                  </div>
                </MobileCard>
              )
            })}
          </div>
        </>
      )}
    </MobileAppShell>
  )
}
