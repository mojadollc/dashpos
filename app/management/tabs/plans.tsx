"use client"

import { useState } from "react"
import { Plus, Pencil, Trash2, Check, X, RefreshCw } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import type { SubscriptionPlan, CustomerSubscription, SubscriptionFeatures, SubscriptionTier } from "@/lib/firebase/types"

const FEATURE_LABELS: Record<keyof SubscriptionFeatures, string> = {
  pos: "POS System", inventory: "Inventory", ewallet: "E-Wallet / E-Load", reports: "Reports",
  loyalty: "Loyalty Program", utang: "Utang / Credit", aiRestock: "AI Restock",
  multiUser: "Multi-User", exportData: "Export Data", marketIntelligence: "Market Intelligence",
  delivery: "Online Delivery",
}

// Features that require Gold tier or above
const GOLD_REQUIRED_FEATURES = new Set<keyof SubscriptionFeatures>(["ewallet"])

const TIER_COLORS: Record<SubscriptionTier, string> = {
  basic: "bg-slate-100 text-slate-700",
  gold: "bg-yellow-100 text-yellow-700",
  enterprise: "bg-purple-100 text-purple-700",
}

const GOLD_ALL_TRUE: SubscriptionFeatures = {
  pos: true, inventory: true, ewallet: true, reports: true, loyalty: true,
  utang: true, aiRestock: true, multiUser: true, exportData: true,
  marketIntelligence: true, delivery: true,
}
const BASIC_FEATURES: SubscriptionFeatures = {
  pos: true, inventory: true, ewallet: true, reports: true, loyalty: false,
  utang: false, aiRestock: false, multiUser: false, exportData: false,
  marketIntelligence: false, delivery: false,
}

interface Props {
  plans: SubscriptionPlan[]
  customers: CustomerSubscription[]
  onRefresh: () => void
}

export function PlansTab({ plans, customers, onRefresh }: Props) {
  const { toast } = useToast()
  const [dialog, setDialog] = useState(false)
  const [editing, setEditing] = useState<SubscriptionPlan | null>(null)
  const [form, setForm] = useState<Partial<SubscriptionPlan>>({})

  const openNew = () => {
    setEditing(null)
    setForm({
      tier: "basic", name: "", price: 0, description: "", isActive: true,
      features: { ...BASIC_FEATURES },
    })
    setDialog(true)
  }

  const openEdit = (plan: SubscriptionPlan) => {
    setEditing(plan)
    const canonical = plan.tier === "gold" || plan.tier === "enterprise" ? GOLD_ALL_TRUE : BASIC_FEATURES
    setForm({ ...plan, features: { ...canonical, ...plan.features } })
    setDialog(true)
  }

  const save = async () => {
    if (!form.name || form.price === undefined) return
    try {
      const { id, updatedAt, ...rest } = form as any
      await fetch("/api/management/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing?.id ? { id: editing.id, ...rest } : rest),
      })
      toast({ title: editing ? "Plan updated" : "Plan created" })
      setDialog(false)
      onRefresh()
    } catch {
      toast({ title: "Failed to save plan", variant: "destructive" })
    }
  }

  const deletePlan = async (id: string) => {
    if (!confirm("Delete this plan?")) return
    await fetch(`/api/management/plans?id=${id}`, { method: "DELETE" })
    toast({ title: "Plan deleted" })
    onRefresh()
  }

  const syncFeatures = async () => {
    if (!confirm("Sync features from plans to ALL customers?")) return
    const planMap = new Map(plans.map(p => [p.id, p]))
    for (const c of customers) {
      const plan = planMap.get(c.planId)
      if (!plan) continue
      const tierDefaults = (plan.tier === "gold" || plan.tier === "enterprise") ? GOLD_ALL_TRUE : BASIC_FEATURES
      const features: SubscriptionFeatures = { ...tierDefaults, ...(plan.features ?? {}) }
      await fetch("/api/management/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: c.id, features }),
      })
    }
    toast({ title: `Synced features for ${customers.length} customers` })
    onRefresh()
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Subscription Plans</h2>
          <p className="text-sm text-slate-500">{plans.length} plans configured</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={syncFeatures}>
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Sync to Customers
          </Button>
          <Button size="sm" onClick={openNew}>
            <Plus className="h-3.5 w-3.5 mr-1.5" /> New Plan
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map(plan => (
          <Card key={plan.id} className={!plan.isActive ? "opacity-60" : ""}>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${TIER_COLORS[plan.tier]}`}>
                    {plan.tier.toUpperCase()}
                  </span>
                  <CardTitle className="text-lg">{plan.name}</CardTitle>
                  <p className="text-2xl font-bold text-slate-900">
                    ₱{plan.price.toLocaleString()}
                    <span className="text-sm font-normal text-slate-500">/mo</span>
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(plan)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500 hover:text-red-600" onClick={() => deletePlan(plan.id!)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              {plan.description && <p className="text-xs text-slate-500">{plan.description}</p>}
            </CardHeader>
            <CardContent className="pt-0 space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(FEATURE_LABELS) as (keyof SubscriptionFeatures)[]).map(f => (
                  <div key={f} className="flex items-center gap-1.5 text-xs">
                    {plan.features[f]
                      ? <Check className="h-3 w-3 text-green-500 shrink-0" />
                      : <X className="h-3 w-3 text-slate-300 shrink-0" />}
                    <span className={plan.features[f] ? "text-slate-700" : "text-slate-400"}>{FEATURE_LABELS[f]}</span>
                    {GOLD_REQUIRED_FEATURES.has(f) && (
                      <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-yellow-100 text-yellow-700 ml-auto">Gold</span>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-1 border-t">
                <Switch
                  checked={plan.isActive}
                  onCheckedChange={async v => {
                    await fetch("/api/management/plans", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ id: plan.id, isActive: v }),
                    })
                    onRefresh()
                  }}
                />
                <span className="text-xs text-slate-500">{plan.isActive ? "Active" : "Inactive"}</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Plan" : "New Plan"}</DialogTitle>
            <DialogDescription>Configure plan details and features</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Plan Name</Label>
                <Input value={form.name ?? ""} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Basic" />
              </div>
              <div className="space-y-1.5">
                <Label>Tier</Label>
                <Select value={form.tier} onValueChange={v => setForm(p => ({ ...p, tier: v as SubscriptionTier }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="basic">Basic</SelectItem>
                    <SelectItem value="gold">Gold</SelectItem>
                    <SelectItem value="enterprise">Enterprise</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Monthly Price (₱)</Label>
              <Input type="number" min={0} value={form.price ?? ""} onChange={e => setForm(p => ({ ...p, price: Number(e.target.value) }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Input value={form.description ?? ""} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Features</Label>
              <div className="grid grid-cols-2 gap-2 rounded-lg border p-3 bg-slate-50">
                {(Object.keys(FEATURE_LABELS) as (keyof SubscriptionFeatures)[]).map(f => (
                  <div key={f} className="flex items-center gap-2">
                    <Switch
                      checked={form.features?.[f] ?? false}
                      onCheckedChange={v => setForm(p => ({ ...p, features: { ...(p.features as SubscriptionFeatures), [f]: v } }))}
                    />
                    <span className="text-sm">{FEATURE_LABELS[f]}</span>
                    {GOLD_REQUIRED_FEATURES.has(f) && (
                      <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-yellow-100 text-yellow-700">Gold</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={form.isActive ?? true} onCheckedChange={v => setForm(p => ({ ...p, isActive: v }))} />
              <Label>Active (visible to customers)</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(false)}>Cancel</Button>
            <Button onClick={save} disabled={!form.name || form.price === undefined}>Save Plan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
