"use client"

import type React from "react"
import { cn } from "@/lib/utils"
import { useState } from "react"
import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react"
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

const generateRef = () => "MJD_000" + Math.random().toString().slice(2, 9)
const emptyForm = () => ({ amount: "", charge: "", customerName: "", customerNumber: "", referenceNumber: generateRef() })

const CHARGE_TIERS: [number, number, number][] = [
  [1,200,5],[201,500,10],[501,1000,15],[1001,1500,20],[1501,2000,25],
  [2001,2500,30],[2501,3000,35],[3001,3500,40],[3501,4000,45],[4001,4500,50],
  [4501,5000,55],[5001,5500,60],[5501,6000,65],[6001,6500,70],[6501,7000,75],
  [7001,8500,80],[8501,9000,85],[9001,9500,90],[9501,10000,95],[10001,11000,100],
  [11001,12000,105],[12001,13000,110],[13001,14000,115],[14001,15000,120],[15001,16000,125],
  [16001,17000,130],[17001,18000,135],[18001,19000,140],[19001,20000,145],[20001,21000,150],
  [21001,22000,155],[22001,23000,160],[23001,24000,165],[24001,25000,170],[25001,26000,175],
  [26001,27000,180],[27001,28000,185],[28001,29000,190],[29001,30000,195],[30001,31000,200],
  [31001,32000,205],[32001,33000,210],[33001,34000,215],[34001,35000,220],[35001,36000,225],
  [36001,37000,230],[37001,38000,235],[38001,39000,240],[39001,40000,245],[40001,41000,250],
  [41001,42000,255],[42001,43000,260],[43001,44000,265],[44001,45000,270],[45001,46000,275],
  [46001,47000,280],[47001,48000,285],[48001,49000,290],[49001,50000,295],
]

function getChargeRate(amount: number): string {
  if (!amount || amount <= 0) return ""
  const tier = CHARGE_TIERS.find(([min, max]) => amount >= min && amount <= max)
  return tier ? String(tier[2]) : ""
}

export function TransactionForm({ commissionSettings, onSuccess, defaultTab }: TransactionFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [provider, setProvider] = useState<"gcash" | "maya">("gcash")
  const [activeTab, setActiveTab] = useState(defaultTab ?? "cashin")
  const { toast } = useToast()

  const [cashinForm, setCashinForm] = useState(emptyForm)
  const [cashoutForm, setCashoutForm] = useState(emptyForm)
  const [loadForm, setLoadForm] = useState(emptyForm)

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
    if (type !== "load" && form.charge.trim() === "") {
      toast({ title: "Charge fee is required", variant: "destructive" }); return
    }
    if (!form.referenceNumber.trim()) {
      toast({ title: "Reference number is required", variant: "destructive" }); return
    }
    setIsSubmitting(true)
    try {
      const charge = parseFloat(form.charge) || 0
      const rate = amount > 0 ? charge / amount : 0
      await postTransaction({ type, provider, amount, commissionRate: rate, commission: charge, profit: charge, customerName: form.customerName.trim(), customerNumber: form.customerNumber.trim(), referenceNumber: form.referenceNumber.trim(), status: "completed" })
      toast({ title: "✅ Done!", description: `Commission earned: ₱${charge.toFixed(2)}` })
      setForm(emptyForm())
      onSuccess()
    } catch (error) {
      toast({ title: "Error", description: error instanceof Error ? error.message : "Failed", variant: "destructive" })
    } finally { setIsSubmitting(false) }
  }

  const chargeValid = (form: { charge: string }, type: "cashin" | "cashout" | "load") =>
    type === "load" || (form.charge.trim() !== "" && !isNaN(parseFloat(form.charge)))

  const tabColor = (type: "cashin" | "cashout" | "load") =>
    type === "cashin" ? "bg-blue-600" : type === "cashout" ? "bg-orange-500" : "bg-violet-600"

  const btnLabel = (type: "cashin" | "cashout" | "load") =>
    isSubmitting ? "Processing..." : type === "cashin" ? "Complete Cash-In" : type === "cashout" ? "Complete Cash-Out" : "Complete Load"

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

        {/* ── Cash-In ── */}
        <TabsContent value="cashin">
          <form onSubmit={e => handleSubmit(e, "cashin")}>
            <div className="space-y-4 pt-4">
              <div className="bg-muted/40 rounded-2xl px-4 py-4">
                <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-2">Amount</p>
                <div className="flex items-center gap-2">
                  <span className="text-3xl font-black text-muted-foreground">₱</span>
                  <input type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00"
                    value={cashinForm.amount}
                    onChange={e => {
                      const val = e.target.value
                      const rate = getChargeRate(parseFloat(val))
                      setCashinForm(f => ({ ...f, amount: val, charge: rate || f.charge }))
                    }}
                    className="flex-1 bg-transparent text-3xl font-black text-foreground focus:outline-none placeholder:text-muted-foreground/40 w-0" />
                </div>
                {cashinForm.charge && !isNaN(parseFloat(cashinForm.charge)) && parseFloat(cashinForm.charge) > 0 && (
                  <p className="text-[12px] font-semibold text-green-600 mt-2">Commission: ₱{parseFloat(cashinForm.charge).toFixed(2)}</p>
                )}
              </div>
              <div>
                <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Charge / Fee (₱) <span className="text-red-500">*</span></Label>
                <Input type="number" inputMode="decimal" step="0.01" min="0" placeholder="Enter charge fee"
                  value={cashinForm.charge}
                  onChange={e => setCashinForm(f => ({ ...f, charge: e.target.value }))}
                  className="mt-1.5 h-11 rounded-xl bg-muted/40 border-0 focus-visible:ring-1" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Customer Name</Label>
                  <Input placeholder="Juan Dela Cruz" value={cashinForm.customerName}
                    onChange={e => setCashinForm(f => ({ ...f, customerName: e.target.value }))}
                    className="mt-1.5 h-11 rounded-xl bg-muted/40 border-0 focus-visible:ring-1" />
                </div>
                <div>
                  <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Mobile No.</Label>
                  <Input placeholder="09XX XXX XXXX" value={cashinForm.customerNumber}
                    onChange={e => setCashinForm(f => ({ ...f, customerNumber: e.target.value }))}
                    className="mt-1.5 h-11 rounded-xl bg-muted/40 border-0 focus-visible:ring-1" />
                </div>
              </div>
              <div>
                <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Reference Number *</Label>
                <Input placeholder="XXXXXXXXXX" value={cashinForm.referenceNumber}
                  onChange={e => setCashinForm(f => ({ ...f, referenceNumber: e.target.value }))}
                  className="mt-1.5 h-11 rounded-xl bg-muted/40 border-0 focus-visible:ring-1" />
              </div>
              <button type="submit" disabled={isSubmitting || !chargeValid(cashinForm, "cashin")}
                className={`w-full h-12 rounded-2xl text-white font-black text-[15px] ${tabColor("cashin")} disabled:opacity-50 shadow-lg transition-all active:scale-[0.98]`}>
                {btnLabel("cashin")}
              </button>
            </div>
          </form>
        </TabsContent>

        {/* ── Cash-Out ── */}
        <TabsContent value="cashout">
          <form onSubmit={e => handleSubmit(e, "cashout")}>
            <div className="space-y-4 pt-4">
              <div className="bg-muted/40 rounded-2xl px-4 py-4">
                <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-2">Amount</p>
                <div className="flex items-center gap-2">
                  <span className="text-3xl font-black text-muted-foreground">₱</span>
                  <input type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00"
                    value={cashoutForm.amount}
                    onChange={e => {
                      const val = e.target.value
                      const rate = getChargeRate(parseFloat(val))
                      setCashoutForm(f => ({ ...f, amount: val, charge: rate || f.charge }))
                    }}
                    className="flex-1 bg-transparent text-3xl font-black text-foreground focus:outline-none placeholder:text-muted-foreground/40 w-0" />
                </div>
                {cashoutForm.charge && !isNaN(parseFloat(cashoutForm.charge)) && parseFloat(cashoutForm.charge) > 0 && (
                  <p className="text-[12px] font-semibold text-green-600 mt-2">Commission: ₱{parseFloat(cashoutForm.charge).toFixed(2)}</p>
                )}
              </div>
              <div>
                <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Charge / Fee (₱) <span className="text-red-500">*</span></Label>
                <Input type="number" inputMode="decimal" step="0.01" min="0" placeholder="Enter charge fee"
                  value={cashoutForm.charge}
                  onChange={e => setCashoutForm(f => ({ ...f, charge: e.target.value }))}
                  className="mt-1.5 h-11 rounded-xl bg-muted/40 border-0 focus-visible:ring-1" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Customer Name</Label>
                  <Input placeholder="Juan Dela Cruz" value={cashoutForm.customerName}
                    onChange={e => setCashoutForm(f => ({ ...f, customerName: e.target.value }))}
                    className="mt-1.5 h-11 rounded-xl bg-muted/40 border-0 focus-visible:ring-1" />
                </div>
                <div>
                  <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Mobile No.</Label>
                  <Input placeholder="09XX XXX XXXX" value={cashoutForm.customerNumber}
                    onChange={e => setCashoutForm(f => ({ ...f, customerNumber: e.target.value }))}
                    className="mt-1.5 h-11 rounded-xl bg-muted/40 border-0 focus-visible:ring-1" />
                </div>
              </div>
              <div>
                <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Reference Number *</Label>
                <Input placeholder="XXXXXXXXXX" value={cashoutForm.referenceNumber}
                  onChange={e => setCashoutForm(f => ({ ...f, referenceNumber: e.target.value }))}
                  className="mt-1.5 h-11 rounded-xl bg-muted/40 border-0 focus-visible:ring-1" />
              </div>
              <button type="submit" disabled={isSubmitting || !chargeValid(cashoutForm, "cashout")}
                className={`w-full h-12 rounded-2xl text-white font-black text-[15px] ${tabColor("cashout")} disabled:opacity-50 shadow-lg transition-all active:scale-[0.98]`}>
                {btnLabel("cashout")}
              </button>
            </div>
          </form>
        </TabsContent>

        {/* ── Load ── */}
        <TabsContent value="load">
          <form onSubmit={e => handleSubmit(e, "load")}>
            <div className="space-y-4 pt-4">
              <div className="bg-muted/40 rounded-2xl px-4 py-4">
                <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-2">Amount</p>
                <div className="flex items-center gap-2">
                  <span className="text-3xl font-black text-muted-foreground">₱</span>
                  <input type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00"
                    value={loadForm.amount}
                    onChange={e => setLoadForm(f => ({ ...f, amount: e.target.value }))}
                    className="flex-1 bg-transparent text-3xl font-black text-foreground focus:outline-none placeholder:text-muted-foreground/40 w-0" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Customer Name</Label>
                  <Input placeholder="Juan Dela Cruz" value={loadForm.customerName}
                    onChange={e => setLoadForm(f => ({ ...f, customerName: e.target.value }))}
                    className="mt-1.5 h-11 rounded-xl bg-muted/40 border-0 focus-visible:ring-1" />
                </div>
                <div>
                  <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Mobile No.</Label>
                  <Input placeholder="09XX XXX XXXX" value={loadForm.customerNumber}
                    onChange={e => setLoadForm(f => ({ ...f, customerNumber: e.target.value }))}
                    className="mt-1.5 h-11 rounded-xl bg-muted/40 border-0 focus-visible:ring-1" />
                </div>
              </div>
              <div>
                <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Reference Number *</Label>
                <Input placeholder="XXXXXXXXXX" value={loadForm.referenceNumber}
                  onChange={e => setLoadForm(f => ({ ...f, referenceNumber: e.target.value }))}
                  className="mt-1.5 h-11 rounded-xl bg-muted/40 border-0 focus-visible:ring-1" />
              </div>
              <button type="submit" disabled={isSubmitting}
                className={`w-full h-12 rounded-2xl text-white font-black text-[15px] ${tabColor("load")} disabled:opacity-50 shadow-lg transition-all active:scale-[0.98]`}>
                {btnLabel("load")}
              </button>
            </div>
          </form>
        </TabsContent>
      </Tabs>
    </div>
  )
}
