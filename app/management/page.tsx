"use client"

import { useState, useEffect } from "react"
import {
  Shield, RefreshCw, LogOut, LayoutDashboard, Users, CreditCard,
  TrendingUp, Store, Globe, Receipt, Truck, Menu, X, ChevronRight, Archive, Wifi,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { PWAInstallPrompt } from "@/components/pwa-install-prompt"
import type { SubscriptionPlan, CustomerSubscription, Affiliate, AffiliateWithdrawal, SiteVisit } from "@/lib/firebase/types"

// Tab components
import { OverviewTab } from "./tabs/overview"
import { PlansTab } from "./tabs/plans"
import { CustomersTab } from "./tabs/customers"
import { AffiliatesTab } from "./tabs/affiliates"
import { StoresTab } from "./tabs/stores"
import { VisitorsTab } from "./tabs/visitors"
import { ExpensesTab } from "./tabs/expenses"
import { DeliveryTab } from "./tabs/delivery"
import { BackupsTab } from "./tabs/backups"
import { GbitsSkuTab } from "./tabs/gbits-sku"

const ADMIN_PIN = process.env.NEXT_PUBLIC_ADMIN_PIN ?? "superadmin2024"
const ADMIN_SESSION_KEY = "mgmt_admin_session"
const SESSION_DURATION_MS = 8 * 60 * 60 * 1000

const NAV_ITEMS = [
  { id: "overview",   label: "Overview",   icon: LayoutDashboard },
  { id: "customers",  label: "Customers",  icon: Users },
  { id: "plans",      label: "Plans",      icon: CreditCard },
  { id: "affiliates", label: "Affiliates", icon: TrendingUp },
  { id: "stores",     label: "Store Data", icon: Store },
  { id: "visitors",   label: "Visitors",   icon: Globe },
  { id: "expenses",   label: "Expenses",   icon: Receipt },
  { id: "delivery",   label: "Delivery",   icon: Truck },
  { id: "backups",    label: "Backups",    icon: Archive },
  { id: "gbits-sku",  label: "GBits SKU",  icon: Wifi },
]

export default function ManagementPage() {
  const { toast } = useToast()
  const [authed, setAuthed] = useState(false)
  const [pin, setPin] = useState("")
  const [pinError, setPinError] = useState(false)
  const [activeTab, setActiveTab] = useState("overview")
  const [sidebarOpen, setSidebarOpen] = useState(false)

  // Shared data
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [customers, setCustomers] = useState<CustomerSubscription[]>([])
  const [affiliates, setAffiliates] = useState<Affiliate[]>([])
  const [withdrawals, setWithdrawals] = useState<AffiliateWithdrawal[]>([])
  const [visits, setVisits] = useState<SiteVisit[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(ADMIN_SESSION_KEY)
      if (!raw) return
      const { expiresAt } = JSON.parse(raw)
      if (Date.now() < expiresAt) setAuthed(true)
    } catch {}
  }, [])

  const handleLogin = () => {
    if (pin === ADMIN_PIN) {
      setAuthed(true)
      setPinError(false)
      sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({ expiresAt: Date.now() + SESSION_DURATION_MS }))
    } else {
      setPinError(true)
    }
  }

  const handleLogout = () => {
    setAuthed(false)
    sessionStorage.removeItem(ADMIN_SESSION_KEY)
    setPin("")
  }

  const loadAll = async () => {
    setLoading(true)
    try {
      const [pRes, cRes, aRes, wRes] = await Promise.all([
        fetch("/api/management/plans"),
        fetch("/api/management/customers"),
        fetch("/api/management/affiliates"),
        fetch("/api/management/withdrawals"),
      ])
      const [p, c, a, w] = await Promise.all([pRes.json(), cRes.json(), aRes.json(), wRes.json()])
      setPlans(p.data ?? [])
      setCustomers(c.data ?? [])
      setAffiliates(a.data ?? [])
      setWithdrawals(w.data ?? [])
    } catch {
      toast({ title: "Error loading data", variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }

  const loadVisits = async () => {
    try {
      const res = await fetch("/api/management/visits")
      const { data } = await res.json()
      setVisits(data ?? [])
    } catch {
      toast({ title: "Error loading visits", variant: "destructive" })
    }
  }

  useEffect(() => {
    if (authed) loadAll()
  }, [authed])

  // ── PIN Gate ───────────────────────────────────────────────────────────────
  if (!authed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <PWAInstallPrompt />
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-lg border p-8">
          <div className="flex flex-col items-center mb-6">
            <div className="h-14 w-14 rounded-2xl bg-slate-900 flex items-center justify-center mb-4">
              <Shield className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">Admin Panel</h1>
            <p className="text-sm text-slate-500 mt-1">Enter your PIN to continue</p>
          </div>
          <div className="space-y-3">
            <input
              type="password"
              autoFocus
              value={pin}
              onChange={e => { setPin(e.target.value); setPinError(false) }}
              onKeyDown={e => e.key === "Enter" && handleLogin()}
              placeholder="Admin PIN"
              className={`w-full h-11 rounded-lg border px-4 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 transition-all ${
                pinError ? "border-red-400 bg-red-50" : "border-slate-200"
              }`}
            />
            {pinError && <p className="text-xs text-red-500 text-center">Incorrect PIN. Try again.</p>}
            <Button className="w-full bg-slate-900 hover:bg-slate-800 text-white" onClick={handleLogin}>
              Unlock
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const activeNav = NAV_ITEMS.find(n => n.id === activeTab)

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <PWAInstallPrompt />

      {/* ── Sidebar ── */}
      <>
        {/* Mobile overlay */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/40 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <aside className={`
          fixed top-0 left-0 h-full z-40 w-60 bg-white border-r flex flex-col
          transition-transform duration-200
          ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
          lg:translate-x-0 lg:static lg:z-auto
        `}>
          {/* Logo */}
          <div className="h-16 flex items-center gap-3 px-5 border-b shrink-0">
            <div className="h-8 w-8 rounded-lg bg-slate-900 flex items-center justify-center">
              <Shield className="h-4 w-4 text-white" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 leading-tight">Payroo Admin</p>
              <p className="text-[10px] text-slate-400 leading-tight">Management Panel</p>
            </div>
            <button className="ml-auto lg:hidden" onClick={() => setSidebarOpen(false)}>
              <X className="h-4 w-4 text-slate-400" />
            </button>
          </div>

          {/* Nav */}
          <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-0.5">
            {NAV_ITEMS.map(item => {
              const Icon = item.icon
              const active = activeTab === item.id
              return (
                <button
                  key={item.id}
                  onClick={() => { setActiveTab(item.id); setSidebarOpen(false) }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                    active
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                  {active && <ChevronRight className="h-3.5 w-3.5 ml-auto opacity-60" />}
                </button>
              )
            })}
          </nav>

          {/* Footer */}
          <div className="p-3 border-t shrink-0">
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </aside>
      </>

      {/* ── Main Content ── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="h-16 bg-white border-b flex items-center gap-4 px-6 shrink-0">
          <button className="lg:hidden" onClick={() => setSidebarOpen(true)}>
            <Menu className="h-5 w-5 text-slate-600" />
          </button>
          <div>
            <h1 className="text-base font-semibold text-slate-900">{activeNav?.label}</h1>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadAll} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-6">
          {activeTab === "overview" && (
            <OverviewTab customers={customers} plans={plans} affiliates={affiliates} loading={loading} />
          )}
          {activeTab === "customers" && (
            <CustomersTab customers={customers} plans={plans} onRefresh={loadAll} />
          )}
          {activeTab === "plans" && (
            <PlansTab plans={plans} customers={customers} onRefresh={loadAll} />
          )}
          {activeTab === "affiliates" && (
            <AffiliatesTab affiliates={affiliates} withdrawals={withdrawals} onRefresh={loadAll} />
          )}
          {activeTab === "stores" && (
            <StoresTab customers={customers} />
          )}
          {activeTab === "visitors" && (
            <VisitorsTab visits={visits} onRefresh={loadVisits} />
          )}
          {activeTab === "expenses" && (
            <ExpensesTab />
          )}
          {activeTab === "delivery" && (
            <DeliveryTab />
          )}
          {activeTab === "backups" && (
            <BackupsTab />
          )}
          {activeTab === "gbits-sku" && (
            <GbitsSkuTab />
          )}
        </main>
      </div>
    </div>
  )
}
