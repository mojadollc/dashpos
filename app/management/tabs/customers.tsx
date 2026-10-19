"use client"

import { useState } from "react"
import { Plus, Pencil, Trash2, Search, Mail, Eye, Loader2, Bell, Calendar, ExternalLink } from "lucide-react"
import { todayStartPH, toPHDateString } from "@/lib/ph-time"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import type { SubscriptionPlan, CustomerSubscription } from "@/lib/firebase/types"

const STATUS_COLORS: Record<CustomerSubscription["status"], string> = {
  active: "bg-green-100 text-green-700",
  pending: "bg-amber-100 text-amber-700",
  expired: "bg-red-100 text-red-700",
  suspended: "bg-slate-100 text-slate-600",
}

interface Props {
  customers: CustomerSubscription[]
  plans: SubscriptionPlan[]
  onRefresh: () => void
}

export function CustomersTab({ customers, plans, onRefresh }: Props) {
  const { toast } = useToast()
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | CustomerSubscription["status"]>("all")
  const [dialog, setDialog] = useState(false)
  const [editing, setEditing] = useState<CustomerSubscription | null>(null)
  const [form, setForm] = useState<Partial<CustomerSubscription>>({})
  const [detailCust, setDetailCust] = useState<CustomerSubscription | null>(null)
  const [sendingWelcome, setSendingWelcome] = useState<string | null>(null)
  const [sendingFollowUp, setSendingFollowUp] = useState<string | null>(null)
  const [notifyingExpiry, setNotifyingExpiry] = useState(false)
  const [planDialog, setPlanDialog] = useState<CustomerSubscription | null>(null)
  const [planChanging, setPlanChanging] = useState(false)
  const [selectedPlanId, setSelectedPlanId] = useState("")

  const filtered = customers.filter(c => {
    const q = search.toLowerCase()
    const matchSearch = c.ownerName.toLowerCase().includes(q) ||
      c.storeName.toLowerCase().includes(q) ||
      c.ownerEmail.toLowerCase().includes(q)
    const matchStatus = statusFilter === "all" || c.status === statusFilter
    return matchSearch && matchStatus
  })

  const openNew = () => {
    setEditing(null)
    const now = new Date()
    const end = new Date(); end.setMonth(end.getMonth() + 1)
    setForm({
      ownerName: "", ownerEmail: "", storeName: "", phone: "",
      planId: plans[0]?.id ?? "", tier: plans[0]?.tier ?? "basic",
      status: "active", notes: "",
      startDate: now.toISOString() as any,
      endDate: end.toISOString() as any,
    })
    setDialog(true)
  }

  const openEdit = (c: CustomerSubscription) => {
    setEditing(c)
    setForm({ ...c })
    setDialog(true)
  }

  const save = async () => {
    if (!form.ownerName || !form.storeName || !form.planId) return
    const selectedPlan = plans.find(p => p.id === form.planId)
    const payload = { ...form, tier: selectedPlan?.tier ?? form.tier, features: selectedPlan?.features ?? form.features }
    try {
      if (editing?.id) {
        await fetch("/api/management/customers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editing.id, ...payload }),
        })
        toast({ title: "Subscription updated" })
      } else {
        const storeId = String(Math.floor(1000 + Math.random() * 9000))
        await fetch("/api/management/customers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, externalId: storeId, features: selectedPlan?.features }),
        })
        toast({ title: "Customer added", description: `Store ID: ${storeId}` })
      }
      setDialog(false)
      onRefresh()
    } catch (err: any) {
      toast({ title: "Failed to save", description: err.message, variant: "destructive" })
    }
  }

  const deleteCust = async (id: string) => {
    if (!confirm("Remove this customer?")) return
    await fetch(`/api/management/customers?id=${id}`, { method: "DELETE" })
    toast({ title: "Removed" })
    onRefresh()
  }

  const sendWelcomeEmail = async (c: CustomerSubscription) => {
    if (!c.ownerEmail || !c.externalId) return
    setSendingWelcome(c.id!)
    try {
      const ownerRes = await fetch(`/api/store-owner?externalId=${c.externalId}`)
      const { data: ownerData } = await ownerRes.json()
      let ownerPin = ownerData?.pin ?? ""
      const username = ownerData?.username ?? c.ownerName.split(" ")[0].toLowerCase().replace(/[^a-z0-9]/g, "")
      if (!ownerPin) {
        ownerPin = String(Math.floor(100000 + Math.random() * 900000))
        await fetch("/api/store-users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ externalId: c.externalId, name: c.ownerName, username, pin: ownerPin, role: "owner", isActive: true }),
        }).catch(() => {})
      } else {
        ownerPin = String(Math.floor(100000 + Math.random() * 900000))
        await fetch("/api/store-users", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: ownerData.id, pin: ownerPin }),
        }).catch(() => {})
      }
      const plan = plans.find(p => p.id === c.planId)
      const res = await fetch("/api/send-welcome", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName: c.ownerName, ownerEmail: c.ownerEmail, storeName: c.storeName,
          storeId: c.externalId, ownerPin, planName: plan?.name ?? "Basic",
          planPrice: plan?.price ?? 0, appUrl: window.location.origin,
        }),
      })
      if (!res.ok) throw new Error((await res.json()).error)
      toast({ title: `Welcome email sent`, description: `PIN: ${ownerPin}` })
    } catch (err: any) {
      toast({ title: "Failed to send", description: err?.message, variant: "destructive" })
    } finally {
      setSendingWelcome(null)
    }
  }

  const sendFollowUp = async (c: CustomerSubscription) => {
    if (!c.ownerEmail) return
    setSendingFollowUp(c.id!)
    const plan = plans.find(p => p.id === c.planId)
    try {
      const res = await fetch("/api/send-payment-followup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName: c.ownerName, ownerEmail: c.ownerEmail, storeName: c.storeName,
          planName: plan?.name ?? "Subscription", planPrice: plan?.price ?? 0,
          paymentUrl: c.xenditPaymentUrl || undefined, appUrl: window.location.origin,
        }),
      })
      if (!res.ok) throw new Error()
      toast({ title: `Follow-up sent to ${c.ownerEmail}` })
    } catch {
      toast({ title: "Failed to send follow-up", variant: "destructive" })
    } finally {
      setSendingFollowUp(null) }
  }

  const sendExpiryNotices = async () => {
    setNotifyingExpiry(true)
    const today = todayStartPH()
    const sentKey = "expiry_notices_sent"
    const sentLog: Record<string, string> = JSON.parse(localStorage.getItem(sentKey) || "{}")
    const todayStr = toPHDateString()
    let sent = 0
    for (const c of customers) {
      if (!c.ownerEmail || c.status === "suspended" || c.status === "pending") continue
      const endDate = c.endDate ? new Date(c.endDate as any) : null
      if (!endDate) continue
      const daysLeft = Math.ceil((endDate.getTime() - today.getTime()) / 86400000)
      if (daysLeft > 5 || daysLeft < -30) continue
      const logKey = `${c.id}_${todayStr}`
      if (sentLog[logKey]) continue
      const plan = plans.find(p => p.id === c.planId)
      try {
        await fetch("/api/send-expiry-notice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ownerName: c.ownerName, ownerEmail: c.ownerEmail, storeName: c.storeName,
            storeId: c.externalId ?? "", planName: plan?.name ?? "Unknown", planPrice: plan?.price ?? 0,
            expiryDate: endDate.toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" }),
            daysLeft, appUrl: window.location.origin,
          }),
        })
        sentLog[logKey] = todayStr
        sent++
      } catch {}
    }
    localStorage.setItem(sentKey, JSON.stringify(sentLog))
    setNotifyingExpiry(false)
    toast({ title: sent > 0 ? `Sent ${sent} expiry notice${sent > 1 ? "s" : ""}` : "No notices needed" })
  }

  const changePlan = async () => {
    if (!planDialog || !selectedPlanId) return
    const selectedPlan = plans.find(p => p.id === selectedPlanId)
    if (!selectedPlan) return
    setPlanChanging(true)
    try {
      const res = await fetch("/api/management/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: planDialog.id,
          planId: selectedPlan.id,
          tier: selectedPlan.tier,
          features: selectedPlan.features,
          status: "active",
        }),
      })
      if (!res.ok) throw new Error()
      toast({ title: `Plan changed to ${selectedPlan.name}`, description: `Store: ${planDialog.storeName}` })
      setPlanDialog(null)
      onRefresh()
    } catch {
      toast({ title: "Failed to change plan", variant: "destructive" })
    } finally {
      setPlanChanging(false)
    }
  }

  const fmtDate = (d: any) => d ? new Date(d).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" }) : "—"

  const statusCounts = {
    all: customers.length,
    active: customers.filter(c => c.status === "active").length,
    pending: customers.filter(c => c.status === "pending").length,
    expired: customers.filter(c => c.status === "expired").length,
    suspended: customers.filter(c => c.status === "suspended").length,
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Customer Subscriptions</h2>
          <p className="text-sm text-slate-500">{filtered.length} of {customers.length} shown</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input placeholder="Search..." className="pl-8 w-52" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <Button variant="outline" size="sm" onClick={sendExpiryNotices} disabled={notifyingExpiry}>
            <Bell className={`h-3.5 w-3.5 mr-1.5 ${notifyingExpiry ? "animate-pulse" : ""}`} />
            Expiry Notices
          </Button>
          <Button size="sm" onClick={openNew}>
            <Plus className="h-3.5 w-3.5 mr-1.5" /> Add Customer
          </Button>
        </div>
      </div>

      {/* Status filter tabs */}
      <div className="flex gap-1.5 flex-wrap">
        {(["all", "active", "pending", "expired", "suspended"] as const).map(s => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors capitalize ${
              statusFilter === s
                ? "bg-slate-900 text-white"
                : "bg-white border text-slate-600 hover:bg-slate-50"
            }`}
          >
            {s} ({statusCounts[s]})
          </button>
        ))}
      </div>

      {/* Customer list */}
      <div className="space-y-2">
        {filtered.length === 0 && (
          <div className="text-center py-16 text-slate-400">No customers found</div>
        )}
        {filtered.map(c => {
          const plan = plans.find(p => p.id === c.planId)
          const endDate = c.endDate ? new Date(c.endDate as any) : null
          const today = todayStartPH()
          const daysLeft = endDate ? Math.ceil((endDate.getTime() - today.getTime()) / 86400000) : null
          return (
            <Card key={c.id}>
              <CardContent className="p-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-slate-900">{c.storeName}</p>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[c.status]}`}>
                        {c.status}
                      </span>
                      {plan && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          {plan.name} · ₱{plan.price}/mo
                        </span>
                      )}
                      {daysLeft !== null && daysLeft <= 5 && daysLeft > 0 && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">⏰ {daysLeft}d left</span>
                      )}
                    </div>
                    <p className="text-sm text-slate-500">{c.ownerName} · {c.ownerEmail}</p>
                    <div className="flex items-center gap-3 text-xs text-slate-400 flex-wrap">
                      <span className="flex items-center gap-1"><Calendar className="h-3 w-3" /> {fmtDate(c.startDate)} → {fmtDate(c.endDate)}</span>
                      {c.externalId && <span className="font-mono">ID: {c.externalId}</span>}
                    </div>
                  </div>
                  <div className="flex gap-1.5 flex-wrap shrink-0">
                    {c.status === "active" && c.externalId && (
                      <Button variant="outline" size="sm" disabled={sendingWelcome === c.id} onClick={() => sendWelcomeEmail(c)}>
                        {sendingWelcome === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                      </Button>
                    )}
                    {c.status === "pending" && (
                      <Button variant="outline" size="sm" disabled={sendingFollowUp === c.id} onClick={() => sendFollowUp(c)}>
                        {sendingFollowUp === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                      </Button>
                    )}
                    {c.xenditPaymentUrl && (
                      <a href={c.xenditPaymentUrl} target="_blank" rel="noopener noreferrer">
                        <Button variant="outline" size="sm"><ExternalLink className="h-3.5 w-3.5" /></Button>
                      </a>
                    )}
                    <Button variant="outline" size="sm" onClick={() => setDetailCust(c)}>
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="outline" size="sm" className="text-xs px-2" onClick={() => { setSelectedPlanId(c.planId ?? ""); setPlanDialog(c) }}>
                      Plan
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => openEdit(c)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-600" onClick={() => deleteCust(c.id!)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Subscription" : "Add Customer"}</DialogTitle>
            <DialogDescription>Manage customer subscription details</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Owner Name *</Label>
                <Input value={form.ownerName ?? ""} onChange={e => setForm(p => ({ ...p, ownerName: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input value={form.phone ?? ""} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Email *</Label>
              <Input type="email" value={form.ownerEmail ?? ""} onChange={e => setForm(p => ({ ...p, ownerEmail: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Store Name *</Label>
              <Input value={form.storeName ?? ""} onChange={e => setForm(p => ({ ...p, storeName: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Plan *</Label>
              <Select value={form.planId} onValueChange={v => setForm(p => ({ ...p, planId: v }))}>
                <SelectTrigger><SelectValue placeholder="Select plan" /></SelectTrigger>
                <SelectContent>
                  {plans.filter(p => p.isActive).map(p => (
                    <SelectItem key={p.id} value={p.id!}>{p.name} — ₱{p.price}/mo</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={form.status} onValueChange={v => setForm(p => ({ ...p, status: v as CustomerSubscription["status"] }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="expired">Expired</SelectItem>
                    <SelectItem value="suspended">Suspended</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>End Date</Label>
                <Input
                  type="date"
                  value={form.endDate ? new Date(form.endDate as any).toLocaleDateString("en-CA") : ""}
                  onChange={e => {
                    const [y, m, d] = e.target.value.split("-").map(Number)
                    setCustEndDate(new Date(y, m - 1, d, 23, 59, 59).toISOString() as any)
                  }}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea value={form.notes ?? ""} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(false)}>Cancel</Button>
            <Button onClick={save} disabled={!form.ownerName || !form.storeName || !form.planId}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Change Plan Dialog */}
      <Dialog open={!!planDialog} onOpenChange={v => { if (!v) setPlanDialog(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Change Plan</DialogTitle>
            <DialogDescription>{planDialog?.storeName} · ID: {planDialog?.externalId}</DialogDescription>
          </DialogHeader>
          <div className="py-3 space-y-3">
            <div className="text-sm text-slate-500">
              Current: <span className="font-medium text-slate-900 capitalize">{planDialog?.tier}</span>
            </div>
            <Select value={selectedPlanId} onValueChange={setSelectedPlanId}>
              <SelectTrigger><SelectValue placeholder="Select new plan" /></SelectTrigger>
              <SelectContent>
                {plans.filter(p => p.isActive).map(p => (
                  <SelectItem key={p.id} value={p.id!}>
                    {p.name} — ₱{p.price}/mo
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPlanDialog(null)}>Cancel</Button>
            <Button onClick={changePlan} disabled={planChanging || !selectedPlanId || selectedPlanId === planDialog?.planId}>
              {planChanging ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Apply"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail Dialog */}
      <Dialog open={!!detailCust} onOpenChange={v => { if (!v) setDetailCust(null) }}>
        <DialogContent className="max-w-md">
          {detailCust && (
            <>
              <DialogHeader>
                <DialogTitle>{detailCust.storeName}</DialogTitle>
                <DialogDescription>Subscription details</DialogDescription>
              </DialogHeader>
              <div className="space-y-3 py-2">
                {[
                  ["Owner", detailCust.ownerName],
                  ["Email", detailCust.ownerEmail],
                  ["Phone", detailCust.phone || "—"],
                  ["Store ID", detailCust.externalId || "—"],
                  ["Plan", plans.find(p => p.id === detailCust.planId)?.name ?? "—"],
                  ["Status", detailCust.status],
                  ["Start", fmtDate(detailCust.startDate)],
                  ["End", fmtDate(detailCust.endDate)],
                  ["Notes", detailCust.notes || "—"],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between text-sm border-b pb-2 last:border-0">
                    <span className="text-slate-500">{label}</span>
                    <span className="font-medium text-slate-900 text-right max-w-[60%] break-words">{value}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )

  function setCustEndDate(val: any) {
    setForm(p => ({ ...p, endDate: val }))
  }
}
