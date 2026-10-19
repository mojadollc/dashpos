"use client"

import { useState, useEffect } from "react"
import {
  Shield, RefreshCw, LogOut, LayoutDashboard, Users, CreditCard,
  TrendingUp, Store, Globe, Receipt, Truck, Menu, X, ChevronRight,
  Archive, Wifi, KeyRound, Bell, ImagePlus,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { PWAInstallPrompt } from "@/components/pwa-install-prompt"
import type { SubscriptionPlan, CustomerSubscription, Affiliate, AffiliateWithdrawal, SiteVisit } from "@/lib/firebase/types"

import { OverviewTab }   from "./tabs/overview"
import { PlansTab }      from "./tabs/plans"
import { CustomersTab }  from "./tabs/customers"
import { AffiliatesTab } from "./tabs/affiliates"
import { StoresTab }     from "./tabs/stores"
import { VisitorsTab }   from "./tabs/visitors"
import { ExpensesTab }   from "./tabs/expenses"
import { DeliveryTab }   from "./tabs/delivery"
import { BackupsTab }    from "./tabs/backups"
import { GbitsSkuTab }   from "./tabs/gbits-sku"
import { ApiKeysTab }    from "./tabs/api-keys"
import { BrandingTab }   from "./tabs/branding"

const ADMIN_PIN          = process.env.NEXT_PUBLIC_ADMIN_PIN ?? "superadmin2024"
const ADMIN_SESSION_KEY  = "mgmt_admin_session"
const SESSION_DURATION_MS = 8 * 60 * 60 * 1000

type TabId =
  | "overview" | "customers" | "plans" | "affiliates"
  | "stores" | "visitors" | "expenses" | "delivery"
  | "backups" | "gbits-sku" | "api-keys" | "branding"

interface NavItem {
  id: TabId
  label: string
  icon: React.ElementType
  badge?: string
  group?: string
}

const NAV_ITEMS: NavItem[] = [
  { id: "overview",   label: "Overview",    icon: LayoutDashboard, group: "main" },
  { id: "customers",  label: "Customers",   icon: Users,           group: "main" },
  { id: "plans",      label: "Plans",       icon: CreditCard,      group: "main" },
  { id: "affiliates", label: "Affiliates",  icon: TrendingUp,      group: "main" },
  { id: "stores",     label: "Store Data",  icon: Store,           group: "main" },
  { id: "visitors",   label: "Visitors",    icon: Globe,           group: "main" },
  { id: "expenses",   label: "Expenses",    icon: Receipt,         group: "ops" },
  { id: "delivery",   label: "Delivery",    icon: Truck,           group: "ops" },
  { id: "backups",    label: "Backups",     icon: Archive,         group: "ops" },
  { id: "gbits-sku",  label: "GBits SKU",   icon: Wifi,            group: "ops" },
  { id: "branding",   label: "Branding",    icon: ImagePlus,       group: "settings" },
  { id: "api-keys",   label: "API Keys",    icon: KeyRound,        group: "settings" },
]

const GROUPS = [
  { id: "main",     label: "Management" },
  { id: "ops",      label: "Operations" },
  { id: "settings", label: "Settings" },
]

export default function ManagementPage() {
  const { toast } = useToast()
  const [authed, setAuthed]         = useState(false)
  const [pin, setPin]               = useState("")
  const [pinError, setPinError]     = useState(false)
  const [activeTab, setActiveTab]   = useState<TabId>("overview")
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const [plans, setPlans]           = useState<SubscriptionPlan[]>([])
  const [customers, setCustomers]   = useState<CustomerSubscription[]>([])
  const [affiliates, setAffiliates] = useState<Affiliate[]>([])
  const [withdrawals, setWithdrawals] = useState<AffiliateWithdrawal[]>([])
  const [visits, setVisits]         = useState<SiteVisit[]>([])
  const [loading, setLoading]       = useState(false)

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
      setPin("")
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

  useEffect(() => { if (authed) loadAll() }, [authed]) // eslint-disable-line

  // ── PIN Gate ──────────────────────────────────────────────────────────────
  if (!authed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200">
        <PWAInstallPrompt />
        <div className="w-full max-w-sm">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
            {/* Top accent */}
            <div className="h-1.5 bg-gradient-to-r from-slate-700 via-slate-900 to-slate-700" />
            <div className="p-8">
              <div className="flex flex-col items-center mb-8">
                <div className="h-16 w-16 rounded-2xl bg-slate-900 flex items-center justify-center mb-4 shadow-lg">
                  <Shield className="h-8 w-8 text-white" />
                </div>
                <h1 className="text-xl font-bold text-slate-900">Payroo Admin</h1>
                <p className="text-sm text-slate-500 mt-1">Enter your PIN to access the panel</p>
              </div>
              <div className="space-y-3">
                <input
                  type="password"
                  autoFocus
                  value={pin}
                  onChange={e => { setPin(e.target.value); setPinError(false) }}
                  onKeyDown={e => e.key === "Enter" && handleLogin()}
                  placeholder="••••••••"
                  className={`w-full h-12 rounded-xl border px-4 text-sm text-center tracking-widest focus:outline-none focus:ring-2 focus:ring-slate-900 transition-all ${
                    pinError ? "border-red-400 bg-red-50 shake" : "border-slate-200 bg-slate-50"
                  }`}
                />
                {pinError && (
                  <p className="text-xs text-red-500 text-center flex items-center justify-center gap-1">
                    <span>Incorrect PIN. Please try again.</span>
                  </p>
                )}
                <Button className="w-full h-12 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-semibold" onClick={handleLogin}>
                  Unlock Panel
                </Button>
              </div>
            </div>
          </div>
          <p className="text-center text-xs text-slate-400 mt-4">Payroo POS · Admin Management</p>
        </div>
      </div>
    )
  }

  const activeNav = NAV_ITEMS.find(n => n.id === activeTab)
  const pendingWithdrawals = withdrawals.filter(w => w.status === "pending").length
  const pendingCustomers   = customers.filter(c => c.status === "pending").length

  const Sidebar = (
    <aside className={`
      fixed top-0 left-0 h-full z-40 w-64 bg-white border-r border-slate-200 flex flex-col
      transition-transform duration-200 ease-in-out
      ${sidebarOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"}
      lg:translate-x-0 lg:static lg:z-auto lg:shadow-none
    `}>
      {/* Logo */}
      <div className="h-16 flex items-center gap-3 px-5 border-b border-slate-100 shrink-0">
        <div className="h-9 w-9 rounded-xl bg-slate-900 flex items-center justify-center shadow-sm">
          <Shield className="h-4.5 w-4.5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-slate-900 leading-tight">Payroo Admin</p>
          <p className="text-[10px] text-slate-400 leading-tight">Management Panel</p>
        </div>
        <button className="lg:hidden p-1 rounded-lg hover:bg-slate-100" onClick={() => setSidebarOpen(false)}>
          <X className="h-4 w-4 text-slate-400" />
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-4">
        {GROUPS.map(group => {
          const items = NAV_ITEMS.filter(n => n.group === group.id)
          return (
            <div key={group.id}>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-3 mb-1">{group.label}</p>
              <div className="space-y-0.5">
                {items.map(item => {
                  const Icon   = item.icon
                  const active = activeTab === item.id
                  const badge  = item.id === "affiliates" && pendingWithdrawals > 0
                    ? pendingWithdrawals
                    : item.id === "customers" && pendingCustomers > 0
                    ? pendingCustomers
                    : null
                  return (
                    <button
                      key={item.id}
                      onClick={() => { setActiveTab(item.id); setSidebarOpen(false) }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left group ${
                        active
                          ? "bg-slate-900 text-white shadow-sm"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-slate-400 group-hover:text-slate-600"}`} />
                      <span className="flex-1">{item.label}</span>
                      {badge !== null && (
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                          active ? "bg-white/20 text-white" : "bg-red-100 text-red-600"
                        }`}>
                          {badge}
                        </span>
                      )}
                      {item.badge && !badge && (
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                          active ? "bg-white/20 text-white" : "bg-blue-100 text-blue-600"
                        }`}>
                          {item.badge}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="p-3 border-t border-slate-100 shrink-0 space-y-1">
        <div className="px-3 py-2 rounded-xl bg-slate-50 flex items-center gap-2 mb-2">
          <div className="h-7 w-7 rounded-lg bg-slate-200 flex items-center justify-center">
            <Shield className="h-3.5 w-3.5 text-slate-500" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-700 truncate">Admin</p>
            <p className="text-[10px] text-slate-400">Session active</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </aside>
  )

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <PWAInstallPrompt />

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {Sidebar}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center gap-4 px-6 shrink-0 sticky top-0 z-20">
          <button
            className="lg:hidden p-2 rounded-xl hover:bg-slate-100 transition-colors"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-5 w-5 text-slate-600" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            {activeNav && (
              <>
                <div className="h-7 w-7 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                  <activeNav.icon className="h-3.5 w-3.5 text-slate-600" />
                </div>
                <h1 className="text-sm font-semibold text-slate-900 truncate">{activeNav.label}</h1>
              </>
            )}
          </div>

          <div className="ml-auto flex items-center gap-2">
            {/* Quick stats */}
            {pendingCustomers > 0 && (
              <div className="hidden sm:flex items-center gap-1.5 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
                <Bell className="h-3.5 w-3.5" />
                {pendingCustomers} pending
              </div>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={loadAll}
              disabled={loading}
              className="h-9 rounded-xl border-slate-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-6">
          {activeTab === "overview"   && <OverviewTab   customers={customers} plans={plans} affiliates={affiliates} loading={loading} />}
          {activeTab === "customers"  && <CustomersTab  customers={customers} plans={plans} onRefresh={loadAll} />}
          {activeTab === "plans"      && <PlansTab      plans={plans} customers={customers} onRefresh={loadAll} />}
          {activeTab === "affiliates" && <AffiliatesTab affiliates={affiliates} withdrawals={withdrawals} onRefresh={loadAll} />}
          {activeTab === "stores"     && <StoresTab     customers={customers} />}
          {activeTab === "visitors"   && <VisitorsTab   visits={visits} onRefresh={loadVisits} />}
          {activeTab === "expenses"   && <ExpensesTab />}
          {activeTab === "delivery"   && <DeliveryTab />}
          {activeTab === "backups"    && <BackupsTab />}
          {activeTab === "gbits-sku"  && <GbitsSkuTab />}
          {activeTab === "api-keys"   && <ApiKeysTab />}
          {activeTab === "branding"    && <BrandingTab />}
        </main>
      </div>
    </div>
  )
}
