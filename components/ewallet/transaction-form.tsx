"use client"

import type React from "react"
import { cn } from "@/lib/utils"
import { useState } from "react"
import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { CommissionSettings } from "@/lib/types"
import { useToast } from "@/hooks/use-toast"
import { getStoreId } from "@/lib/store-id"

interface TransactionFormProps {
  commissionSettings: CommissionSettings
  onSuccess: () => void
  defaultTab?: "cashin" | "cashout" | "load"
}

export function TransactionForm({ commissionSettings, onSuccess, defaultTab }: TransactionFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [provider, setProvider] = useState<"gcash" | "maya">("gcash")
  const [activeTab, setActiveTab] = useState(defaultTab ?? "cashin")
  const { toast } = useToast()

  const generateRef = () => "MJD_000" + Math.random().toString().slice(2, 9)

  const emptyForm = () => ({ amount: "", charge: "", customerName: "", customerNumber: "", referenceNumber: generateRef() })
  const [cashinForm, setCashinForm] = useState(emptyForm)
  const [cashoutForm, setCashoutForm] = useState(emptyForm)
  const [loadForm, setLoadForm] = useState(emptyForm)

  const getCommissionRate = (type: "cashin" | "cashout", prov: "gcash" | "maya") => {
    if (type === "cashin") return prov === "gcash" ? commissionSettings.gcashCashinRate : commissionSettings.mayaCashinRate
    return prov === "gcash" ? commissionSettings.gcashCashoutRate : commissionSettings.mayaCashoutRate
  }

  const getCharge = (form: { amount: string; charge: string }, type: "cashin" | "cashout" | "load") => {
    const amt = parseFloat(form.amount) || 0
    const manual = parseFloat(form.charge)
    if (!isNaN(manual) && form.charge.trim() !== "") return manual
    if (type === "load") return 0
    return amt * getCommissionRate(type, provider)
  }

  const postTransaction = async (payload: object) => {
    const storeId = getStoreId()
    const res = await fetch("/api/ewallet-transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeId, ...payload }),
    })
    if (!res.ok) throw new Error((await res.json()).error || "Failed")
  }

  const handleSubmit = async (e: React.FormEvent, type: "cashin" | "cashout" | "load") => {
    e.preventDefault()
    const form = type === "cashin" ? cashinForm : type === "cashout" ? cashoutForm : loadForm
    const setForm = type === "cashin" ? setCashinForm : type === "cashout" ? setCashoutForm : setLoadForm
    const amount = parseFloat(form.amount)
    if (!form.amount || isNaN(amount) || amount <= 0) {
      toast({ title: "Enter a valid amount", variant: "destructive" }); return
    }
    if (!form.referenceNumber.trim()) {
      toast({ title: "Reference number is required", variant: "destructive" }); return
    }
    setIsSubmitting(true)
    try {
      const charge = getCharge(form, type)
      const rate = amount > 0 ? charge / amount : 0
      await postTransaction({ type, provider, amount, commissionRate: rate, commission: charge, profit: charge, customerName: form.customerName.trim(), customerNumber: form.customerNumber.trim(), referenceNumber: form.referenceNumber.trim(), status: "completed" })
      toast({ title: "✅ Done!", description: `Commission earned: ₱${charge.toFixed(2)}` })
      setForm(emptyForm())
      onSuccess()
    } catch (error) {
      toast({ title: "Error", description: error instanceof Error ? error.message : "Failed", variant: "destructive" })
    } finally { setIsSubmitting(false) }
  }

  const FormFields = ({ form, setForm, type }: { form: any; setForm: (f: any) => void; type: "cashin" | "cashout" | "load" }) => {
    const amt = parseFloat(form.amount) || 0
    const autoCharge = type === "load" ? 0 : amt * getCommissionRate(type, provider)
    const manual = parseFloat(form.charge)
    const finalCharge = (!isNaN(manual) && form.charge.trim() !== "") ? manual : autoCharge
    const tabColor = type === "cashin" ? "bg-blue-600" : type === "cashout" ? "bg-orange-500" : "bg-violet-600"

    return (
      <div className="space-y-4 pt-4">
        {/* Big amount input */}
        <div className="bg-muted/40 rounded-2xl px-4 py-4">
          <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-2">Amount</p>
          <div className="flex items-center gap-2">
            <span className="text-3xl font-black text-muted-foreground">₱</span>
            <input
              type="number" step="0.01" min="0" placeholder="0.00"
              value={form.amount}
              onChange={e => setForm({ ...form, amount: e.target.value })}
              className="flex-1 bg-transparent text-3xl font-black text-foreground focus:outline-none placeholder:text-muted-foreground/40 w-0"
              required
            />
          </div>
          {finalCharge > 0 && (
            <p className="text-[12px] font-semibold text-green-600 mt-2">
              Commission: ₱{finalCharge.toFixed(2)}
            </p>
          )}
        </div>

        {/* Charge override */}
        <div>
          <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Charge / Fee (₱)</Label>
          <Input
            type="number" step="0.01" min="0" placeholder={autoCharge > 0 ? `Auto: ₱${autoCharge.toFixed(2)}` : "0.00"}
            value={form.charge}
            onChange={e => setForm({ ...form, charge: e.target.value })}
            className="mt-1.5 h-11 rounded-xl bg-muted/40 border-0 focus-visible:ring-1"
          />
        </div>

        {/* Customer info */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Customer Name</Label>
            <Input placeholder="Juan Dela Cruz" value={form.customerName}
              onChange={e => setForm({ ...form, customerName: e.target.value })}
              className="mt-1.5 h-11 rounded-xl bg-muted/40 border-0 focus-visible:ring-1" />
          </div>
          <div>
            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Mobile No.</Label>
            <Input placeholder="09XX XXX XXXX" value={form.customerNumber}
              onChange={e => setForm({ ...form, customerNumber: e.target.value })}
              className="mt-1.5 h-11 rounded-xl bg-muted/40 border-0 focus-visible:ring-1" />
          </div>
        </div>

        {/* Reference */}
        <div>
          <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Reference Number *</Label>
          <Input placeholder="XXXXXXXXXX" value={form.referenceNumber}
            onChange={e => setForm({ ...form, referenceNumber: e.target.value })}
            className="mt-1.5 h-11 rounded-xl bg-muted/40 border-0 focus-visible:ring-1" required />
        </div>

        <button type="submit" disabled={isSubmitting}
          className={`w-full h-12 rounded-2xl text-white font-black text-[15px] ${tabColor} disabled:opacity-50 shadow-lg transition-all active:scale-[0.98]`}>
          {isSubmitting ? "Processing..." : type === "cashin" ? "Complete Cash-In" : type === "cashout" ? "Complete Cash-Out" : "Complete Load"}
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Provider toggle */}
      <div className="flex gap-2 p-1 bg-muted/50 rounded-2xl">
        {(["gcash", "maya"] as const).map(p => (
          <button key={p} type="button" onClick={() => setProvider(p)}
            className={cn(
              "flex-1 h-10 rounded-xl text-[13px] font-black transition-all",
              provider === p
                ? p === "gcash" ? "bg-blue-600 text-white shadow-md" : "bg-emerald-500 text-white shadow-md"
                : "text-muted-foreground hover:text-foreground"
            )}>
            {p === "gcash" ? "GCash" : "Maya"}
          </button>
        ))}
      </div>

      <Tabs value={activeTab} onValueChange={v => setActiveTab(v as any)} className="w-full">
        <TabsList className="grid w-full grid-cols-2 bg-muted/50 p-1 rounded-2xl h-11">
          <TabsTrigger value="cashin"
            className={cn("rounded-xl gap-1.5 text-[13px] font-bold transition-all",
              activeTab === "cashin" ? "bg-blue-600 text-white shadow-md data-[state=active]:bg-blue-600 data-[state=active]:text-white" : "")}>
            <ArrowDownToLine className="h-3.5 w-3.5" />Cash-In
          </TabsTrigger>
          <TabsTrigger value="cashout"
            className={cn("rounded-xl gap-1.5 text-[13px] font-bold transition-all",
              activeTab === "cashout" ? "bg-orange-500 text-white shadow-md data-[state=active]:bg-orange-500 data-[state=active]:text-white" : "")}>
            <ArrowUpFromLine className="h-3.5 w-3.5" />Cash-Out
          </TabsTrigger>
        </TabsList>

        <TabsContent value="cashin">
          <form onSubmit={e => handleSubmit(e, "cashin")}>
            <FormFields form={cashinForm} setForm={setCashinForm} type="cashin" />
          </form>
        </TabsContent>
        <TabsContent value="cashout">
          <form onSubmit={e => handleSubmit(e, "cashout")}>
            <FormFields form={cashoutForm} setForm={setCashoutForm} type="cashout" />
          </form>
        </TabsContent>
        <TabsContent value="load">
          <form onSubmit={e => handleSubmit(e, "load")}>
            <FormFields form={loadForm} setForm={setLoadForm} type="load" />
          </form>
        </TabsContent>
      </Tabs>
    </div>
  )
}
