"use client"

import { useState, useEffect } from "react"
import { Plus, Trash2, RefreshCw, Image as ImageIcon } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { useToast } from "@/hooks/use-toast"

interface Banner {
  id: string; imageUrl: string; title: string; link: string
  order: number; active: boolean; createdAt: any
}

export function DeliveryTab() {
  const { toast } = useToast()
  const [banners, setBanners] = useState<Banner[]>([])
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/management/banners")
      const { data } = await res.json()
      setBanners(data ?? [])
    } catch { toast({ title: "Error loading banners", variant: "destructive" }) }
    finally { setLoading(false) }
  }

  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleAdd = async (file: File) => {
    setUploading(true)
    try {
      const reader = new FileReader()
      reader.onloadend = async () => {
        await fetch("/api/management/banners", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageUrl: reader.result as string, title: "", link: "", order: banners.length, active: true }),
        })
        toast({ title: "Banner added" })
        load()
        setUploading(false)
      }
      reader.readAsDataURL(file)
    } catch { toast({ title: "Failed to add banner", variant: "destructive" }); setUploading(false) }
  }

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this banner?")) return
    await fetch(`/api/management/banners?id=${id}`, { method: "DELETE" })
    toast({ title: "Banner removed" })
    load()
  }

  const handleToggle = async (id: string, active: boolean) => {
    await fetch("/api/management/banners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, active }),
    })
    load()
  }

  const handleUpdate = async (id: string, field: "title" | "link", value: string) => {
    await fetch("/api/management/banners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, [field]: value }),
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Delivery Homepage Banners</h2>
          <p className="text-sm text-slate-500">Manage slide banners shown on the /delivery page</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </Button>
      </div>

      <div className="space-y-3 max-w-2xl">
        {banners.length === 0 && !loading && (
          <div className="text-center py-16 text-slate-400 border-2 border-dashed rounded-xl">
            <ImageIcon className="h-10 w-10 mx-auto mb-3 opacity-40" />
            <p>No banners yet. Add one below.</p>
          </div>
        )}

        {banners.map(b => (
          <Card key={b.id}>
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <img src={b.imageUrl} alt="" className="h-16 w-28 rounded-lg object-cover border shrink-0" />
                <div className="flex-1 min-w-0 space-y-2">
                  <Input placeholder="Title (optional)" defaultValue={b.title ?? ""} onBlur={e => handleUpdate(b.id, "title", e.target.value)} className="h-8 text-sm" />
                  <Input placeholder="Link (e.g. /delivery?store=1234)" defaultValue={b.link ?? ""} onBlur={e => handleUpdate(b.id, "link", e.target.value)} className="h-8 text-sm" />
                </div>
                <div className="flex flex-col items-center gap-1.5 shrink-0">
                  <Switch checked={b.active} onCheckedChange={v => handleToggle(b.id, v)} />
                  <span className="text-[10px] text-slate-400">{b.active ? "Active" : "Hidden"}</span>
                </div>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500 shrink-0" onClick={() => handleDelete(b.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}

        <label className="cursor-pointer block">
          <Button variant="outline" className="w-full gap-2" disabled={uploading} asChild>
            <span><Plus className="h-4 w-4" /> {uploading ? "Uploading..." : "Add Banner Image"}</span>
          </Button>
          <input type="file" accept="image/*" className="hidden" onChange={e => { if (e.target.files?.[0]) handleAdd(e.target.files[0]) }} />
        </label>
      </div>
    </div>
  )
}
