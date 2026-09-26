"use client"

import { Users, CreditCard, TrendingUp, DollarSign, AlertCircle, Clock } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { SubscriptionPlan, CustomerSubscription, Affiliate } from "@/lib/firebase/types"

interface Props {
  customers: CustomerSubscription[]
  plans: SubscriptionPlan[]
  affiliates: Affiliate[]
  loading: boolean
}

export function OverviewTab({ customers, plans, affiliates, loading }: Props) {
  const active = customers.filter(c => c.status === "active")
  const pending = customers.filter(c => c.status === "pending")
  const expired = customers.filter(c => c.status === "expired")
  const revenue = active.reduce((sum, c) => {
    const plan = plans.find(p => p.id === c.planId)
    return sum + (plan?.price ?? 0)
  }, 0)

  const today = new Date(); today.setHours(0, 0, 0, 0)
  const expiringSoon = active.filter(c => {
    if (!c.endDate) return false
    const end = new Date(c.endDate as any)
    const days = Math.ceil((end.getTime() - today.getTime()) / 86400000)
    return days <= 5 && days > 0
  })

  const stats = [
    { label: "Total Customers", value: customers.length, icon: Users, color: "text-blue-600", bg: "bg-blue-50" },
    { label: "Active", value: active.length, icon: TrendingUp, color: "text-green-600", bg: "bg-green-50" },
    { label: "Pending Payment", value: pending.length, icon: Clock, color: "text-amber-600", bg: "bg-amber-50" },
    { label: "Expired", value: expired.length, icon: AlertCircle, color: "text-red-600", bg: "bg-red-50" },
    { label: "Monthly Revenue", value: `₱${revenue.toLocaleString()}`, icon: DollarSign, color: "text-purple-600", bg: "bg-purple-50" },
    { label: "Active Plans", value: plans.filter(p => p.isActive).length, icon: CreditCard, color: "text-slate-600", bg: "bg-slate-100" },
  ]

  return (
    <div className="space-y-6">
      {/* Stats grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {stats.map(s => {
          const Icon = s.icon
          return (
            <Card key={s.label}>
              <CardContent className="p-5">
                <div className={`h-9 w-9 rounded-lg ${s.bg} flex items-center justify-center mb-3`}>
                  <Icon className={`h-4.5 w-4.5 ${s.color}`} />
                </div>
                <p className="text-2xl font-bold text-slate-900">{s.value}</p>
                <p className="text-xs text-slate-500 mt-0.5">{s.label}</p>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {/* Expiring soon */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-slate-700">⏰ Expiring Soon (≤5 days)</CardTitle>
          </CardHeader>
          <CardContent>
            {expiringSoon.length === 0 ? (
              <p className="text-sm text-slate-400 py-4 text-center">No subscriptions expiring soon</p>
            ) : (
              <div className="space-y-2">
                {expiringSoon.map(c => {
                  const end = new Date(c.endDate as any)
                  const days = Math.ceil((end.getTime() - today.getTime()) / 86400000)
                  return (
                    <div key={c.id} className="flex items-center justify-between py-2 border-b last:border-0">
                      <div>
                        <p className="text-sm font-medium text-slate-900">{c.storeName}</p>
                        <p className="text-xs text-slate-500">{c.ownerEmail}</p>
                      </div>
                      <span className="text-xs font-semibold text-amber-600 bg-amber-50 px-2 py-1 rounded-full">
                        {days}d left
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent customers */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-slate-700">🆕 Recent Customers</CardTitle>
          </CardHeader>
          <CardContent>
            {customers.length === 0 ? (
              <p className="text-sm text-slate-400 py-4 text-center">No customers yet</p>
            ) : (
              <div className="space-y-2">
                {[...customers].reverse().slice(0, 6).map(c => {
                  const plan = plans.find(p => p.id === c.planId)
                  return (
                    <div key={c.id} className="flex items-center justify-between py-2 border-b last:border-0">
                      <div>
                        <p className="text-sm font-medium text-slate-900">{c.storeName}</p>
                        <p className="text-xs text-slate-500">{plan?.name ?? "—"}</p>
                      </div>
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        c.status === "active" ? "bg-green-100 text-green-700" :
                        c.status === "pending" ? "bg-amber-100 text-amber-700" :
                        "bg-red-100 text-red-700"
                      }`}>
                        {c.status}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
