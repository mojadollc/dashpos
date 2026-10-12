"use client"

import { useState, useEffect } from "react"
import { Plus, Pencil, Trash2, RefreshCw, Receipt, Upload, Image as ImageIcon, Loader2 } from "lucide-react"
import { nowPHParts } from "@/lib/ph-time"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"]
const CATEGORIES = ["Rent","Electricity","Water","Internet","Supplies","Salary","Transportation","Food","Maintenance","Xendit Fees","Government","Insurance","Marketing","Miscellaneous"]

interface Expense {
  id: string; title: string; amount: number; month: string; year: number
  category: string; notes: string; receiptUrl: string; createdAt: any
}

export function ExpensesTab() {
  const { toast } = useToast()
  const { year: nowYear, month: nowMonth } = nowPHParts()
  const now = { getMonth: () => nowMonth - 1, getFullYear: () => nowYear }
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [loading, setLoading] = useState(false)
  const [dialog, setDialog] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [filterMonth, setFilterMonth] = useState(MONTHS[now.getMonth()])
  const [filterYear, setFilterYear] = useState(now.getFullYear())
  const [form, setForm] = useState({ title: "", amount: "", month: MONTHS[now.getMonth()], year: String(now.getFullYear()), category: "Miscellaneous", notes: "" })
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/management/expenses")
      const { data } = await res.json()
      setExpenses(data ?? [])
    } catch { toast({ title: "Error loading expenses", variant: "destructive" }) }
    finally { setLoading(false) }
  }

  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = expenses.filter(e => e.month === filterMonth && e.year === filterYear)
  const total = filtered.reduce((s, e) => s + e.amount, 0)
  const years = Array.from(new Set(expenses.map(e => e.year).concat(nowYear))).sort((a, b) => b - a)

  const byCategory = new Map<string, number>()
  filtered.forEach(e => byCategory.set(e.category, (byCategory.get(e.category) || 0) + e.amount))
  const categoryData = Array.from(byCategory.entries()).map(([cat, amt]) => ({ cat, amt })).sort((a, b) => b.amt - a.amt)

  const openNew = () => {
    setEditingId(null)
    setForm({ title: "", amount: "", month: MONTHS[nowMonth - 1], year: String(nowYear), category: "Miscellaneous", notes: "" })
    setReceiptPreview(null)
    setDialog(true)
  }

  const openEdit = (e: Expense) => {
    setEditingId(e.id)
    setForm({ title: e.title, amount: String(e.amount), month: e.month, year: String(e.year), category: e.category, notes: e.notes || "" })
    setReceiptPreview(e.receiptUrl || null)
    setDialog(true)
  }

  const handleSave = async () => {
    if (!form.title.trim() || !form.amount) { toast({ title: "Title and amount required", variant: "destructive" }); return }
    setSaving(true)
    try {
      await fetch("/api/management/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          title: form.title.trim(), amount: parseFloat(form.amount),
          month: form.month, year: parseInt(form.year),
          category: form.category, notes: form.notes.trim(),
          receiptUrl: editingId ? (expenses.find(e => e.id === editingId)?.receiptUrl || "") : "",
        }),
      })
      toast({ title: editingId ? "Expense updated" : "Expense added" })
      setDialog(false)
      load()
    } catch (err: any) {
      toast({ title: "Failed to save", description: err.message, variant: "destructive" })
    } finally { setSaving(false) }
  }

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this expense?")) return
    await fetch(`/api/management/expenses?id=${id}`, { method: "DELETE" })
    toast({ title: "Deleted" })
    load()
  }

  const fmtDate = (t: any) => {
    const d = t?.toDate?.()
    return d ? d.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" }) : "—"
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Expenses & Bills</h2>
          <p className="text-sm text-slate-500">{filtered.length} entries · ₱{total.toLocaleString(undefined, { minimumFractionDigits: 2 })} total</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Select value={filterMonth} onValueChange={setFilterMonth}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>{MONTHS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={String(filterYear)} onValueChange={v => setFilterYear(Number(v))}>
            <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
            <SelectContent>{years.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button size="sm" onClick={openNew}><Plus className="h-3.5 w-3.5 mr-1.5" /> Add</Button>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        {/* Category breakdown */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-slate-700">By Category</CardTitle>
          </CardHeader>
          <CardContent>
            {categoryData.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-6">No expenses this month</p>
            ) : (
              <div className="space-y-2">
                {categoryData.map(c => {
                  const pct = total > 0 ? (c.amt / total) * 100 : 0
                  return (
                    <div key={c.cat} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-700">{c.cat}</span>
                        <span className="text-slate-500">₱{c.amt.toLocaleString()} ({pct.toFixed(0)}%)</span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-red-400 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Expense list */}
        <div className="md:col-span-2 space-y-2">
          {filtered.length === 0 ? (
            <div className="text-center py-16 text-slate-400">
              <Receipt className="h-10 w-10 mx-auto mb-3 opacity-40" />
              <p>No expenses for {filterMonth} {filterYear}</p>
            </div>
          ) : (
            filtered.map(e => (
              <Card key={e.id}>
                <CardContent className="p-4">
                  <div className="flex items-center gap-3">
                    {e.receiptUrl ? (
                      <img src={e.receiptUrl} alt="Receipt" className="w-12 h-12 rounded-lg object-cover border cursor-pointer shrink-0" onClick={() => setPreviewUrl(e.receiptUrl)} />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                        <Receipt className="h-5 w-5 text-slate-400" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm text-slate-900 truncate">{e.title}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded">{e.category}</span>
                        <span className="text-xs text-slate-400">{fmtDate(e.createdAt)}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-red-600">₱{e.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
                      <div className="flex gap-1 mt-1 justify-end">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(e)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={() => handleDelete(e.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Expense" : "Add Expense"}</DialogTitle>
            <DialogDescription>Record a bill or expense</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Title *</Label>
              <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="e.g. Electric bill" />
            </div>
            <div className="space-y-1.5">
              <Label>Amount (₱) *</Label>
              <Input type="number" step="0.01" min="0" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Month</Label>
                <Select value={form.month} onValueChange={v => setForm(f => ({ ...f, month: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{MONTHS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Year</Label>
                <Input type="number" min="2024" max="2030" value={form.year} onChange={e => setForm(f => ({ ...f, year: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={form.category} onValueChange={v => setForm(f => ({ ...f, category: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(false)} disabled={saving}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving || !form.title.trim() || !form.amount}>
              {saving ? <><Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> Saving...</> : editingId ? "Update" : "Add"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Receipt preview */}
      <Dialog open={!!previewUrl} onOpenChange={() => setPreviewUrl(null)}>
        <DialogContent className="max-w-lg p-2">
          <DialogHeader><DialogTitle>Receipt</DialogTitle><DialogDescription>Receipt image</DialogDescription></DialogHeader>
          {previewUrl && <img src={previewUrl} alt="Receipt" className="w-full rounded-lg" />}
        </DialogContent>
      </Dialog>
    </div>
  )
}
