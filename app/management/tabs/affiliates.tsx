"use client"

import { useState } from "react"
import { Search, Check, X } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/hooks/use-toast"
import type { Affiliate, AffiliateWithdrawal } from "@/lib/firebase/types"

interface Props {
  affiliates: Affiliate[]
  withdrawals: AffiliateWithdrawal[]
  onRefresh: () => void
}

export function AffiliatesTab({ affiliates, withdrawals, onRefresh }: Props) {
  const { toast } = useToast()
  const [search, setSearch] = useState("")

  const filtered = affiliates.filter(a =>
    a.name.toLowerCase().includes(search.toLowerCase()) ||
    a.email.toLowerCase().includes(search.toLowerCase())
  )

  const pendingWithdrawals = withdrawals.filter(w => w.status === "pending")

  const stats = [
    { label: "Total Affiliates", value: affiliates.length, color: "text-blue-600" },
    { label: "Active", value: affiliates.filter(a => a.isActive).length, color: "text-green-600" },
    { label: "Total Earned", value: `₱${affiliates.reduce((s, a) => s + (a.totalEarned || 0), 0).toLocaleString()}`, color: "text-amber-600" },
    { label: "Pending Withdrawals", value: pendingWithdrawals.length, color: "text-red-600" },
  ]

  const toggleAffiliate = async (id: string, isActive: boolean) => {
    try {
      await fetch("/api/management/affiliates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, isActive }),
      })
      onRefresh()
    } catch {
      toast({ title: "Error updating affiliate", variant: "destructive" })
    }
  }

  const handleWithdrawal = async (w: AffiliateWithdrawal, status: "approved" | "rejected") => {
    const notes = status === "rejected" ? (prompt("Rejection reason (optional):") ?? "") : ""
    try {
      await fetch("/api/management/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: w.id, status, notes, affiliateId: w.affiliateId, amount: w.amount }),
      })
      toast({ title: `Withdrawal ${status}` })
      onRefresh()
    } catch {
      toast({ title: "Error processing withdrawal", variant: "destructive" })
    }
  }

  return (
    <div className="space-y-4">
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {stats.map(s => (
          <Card key={s.label}>
            <CardContent className="p-5">
              <p className="text-2xl font-bold text-slate-900">{s.value}</p>
              <p className="text-xs text-slate-500 mt-0.5">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        {/* Affiliates list */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Affiliates</h2>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input placeholder="Search..." className="pl-8 w-48" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-12 text-slate-400">No affiliates found</div>
          ) : (
            filtered.map(aff => {
              const affWithdrawals = withdrawals.filter(w => w.affiliateId === aff.id && w.status === "pending")
              return (
                <Card key={aff.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-slate-900">{aff.name}</p>
                          <Badge variant={aff.isActive ? "default" : "secondary"} className="text-xs">
                            {aff.isActive ? "Active" : "Inactive"}
                          </Badge>
                          <span className="text-xs font-mono bg-slate-100 px-2 py-0.5 rounded">{aff.referralCode}</span>
                        </div>
                        <p className="text-sm text-slate-500">{aff.email}</p>
                        <div className="flex gap-4 text-xs text-slate-500 flex-wrap">
                          <span>Referrals: <strong className="text-blue-600">{aff.totalReferrals || 0}</strong></span>
                          <span>Earned: <strong className="text-green-600">₱{(aff.totalEarned || 0).toLocaleString()}</strong></span>
                          <span>Wallet: <strong>₱{(aff.walletBalance || 0).toLocaleString()}</strong></span>
                        </div>
                        {affWithdrawals.length > 0 && (
                          <p className="text-xs text-amber-600">⏳ {affWithdrawals.length} pending withdrawal</p>
                        )}
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => toggleAffiliate(aff.id!, !aff.isActive)}
                      >
                        {aff.isActive ? "Deactivate" : "Activate"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })
          )}
        </div>

        {/* Withdrawal requests */}
        <div>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-slate-700">
                Withdrawal Requests
                {pendingWithdrawals.length > 0 && (
                  <span className="ml-2 text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-full">{pendingWithdrawals.length} pending</span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 max-h-[500px] overflow-y-auto">
                {withdrawals.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-6">No withdrawal requests</p>
                ) : (
                  withdrawals.map(w => {
                    const aff = affiliates.find(a => a.id === w.affiliateId)
                    return (
                      <div key={w.id} className="border rounded-lg p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-slate-900">{aff?.name}</p>
                            <p className="text-xs text-slate-500">Account: {w.accountNumber ?? w.gcashNumber}</p>
                          </div>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                            w.status === "approved" ? "bg-green-100 text-green-700" :
                            w.status === "rejected" ? "bg-red-100 text-red-700" :
                            "bg-amber-100 text-amber-700"
                          }`}>
                            {w.status}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-slate-900">₱{w.amount.toLocaleString()}</p>
                        {w.status === "pending" && (
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline" className="flex-1 text-green-600 hover:text-green-700 text-xs"
                              onClick={() => handleWithdrawal(w, "approved")}>
                              <Check className="h-3 w-3 mr-1" /> Approve
                            </Button>
                            <Button size="sm" variant="outline" className="flex-1 text-red-600 hover:text-red-700 text-xs"
                              onClick={() => handleWithdrawal(w, "rejected")}>
                              <X className="h-3 w-3 mr-1" /> Reject
                            </Button>
                          </div>
                        )}
                        {w.notes && <p className="text-xs text-slate-400 italic">{w.notes}</p>}
                      </div>
                    )
                  })
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
