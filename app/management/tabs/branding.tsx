"use client"

import { useState, useEffect, useRef } from "react"
import { ImagePlus, Trash2, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useToast } from "@/hooks/use-toast"

export function BrandingTab() {
  const { toast } = useToast()
  const [logoUrl, setLogoUrl]         = useState("")
  const [loading, setLoading]         = useState(true)
  const [uploading, setUploading]     = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch("/api/management/api-keys")
      .then(r => r.json())
      .then(d => setLogoUrl(d.data?.app_logo_url ?? ""))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const save = async (url: string) => {
    await fetch("/api/management/api-keys", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app_logo_url: url }),
    })
  }

  const handleUpload = async (file: File) => {
    setUploading(true)
    try {
      const form = new FormData()
      form.append("file", file)
      form.append("productId", "admin_logo")
      const res = await fetch("/api/upload", { method: "POST", body: form })
      if (!res.ok) throw new Error()
      const { url } = await res.json()
      setLogoUrl(url)
      await save(url)
      try { localStorage.setItem("app_logo_url", JSON.stringify({ url, at: Date.now() })) } catch {}
      toast({ title: "Logo uploaded" })
    } catch {
      toast({ title: "Upload failed", variant: "destructive" })
    } finally {
      setUploading(false)
    }
  }

  const handleRemove = async () => {
    setLogoUrl("")
    await save("")
    try { localStorage.removeItem("app_logo_url") } catch {}
    toast({ title: "Logo removed" })
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <RefreshCw className="h-5 w-5 animate-spin text-slate-400" />
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-base font-semibold text-slate-900">App Branding</h2>
        <p className="text-sm text-slate-500 mt-0.5">Customize the logo shown in the admin panel and receipts.</p>
      </div>

      <Card>
        <CardHeader className="pb-3 border-b bg-slate-50 rounded-t-lg">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
              <ImagePlus className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-sm font-semibold text-slate-900">App Logo</CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">PNG, JPG, or WebP — max 5 MB</p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-5 flex items-center gap-5">
          <div className="h-24 w-24 rounded-xl border-2 border-dashed border-slate-200 flex items-center justify-center bg-slate-50 shrink-0 overflow-hidden">
            {logoUrl
              ? <img src={logoUrl} alt="App logo" className="h-full w-full object-contain" />
              : <ImagePlus className="h-8 w-8 text-slate-300" />
            }
          </div>
          <div className="space-y-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleUpload(f) }}
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="border-slate-200"
            >
              {uploading
                ? <><RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" />Uploading…</>
                : <><ImagePlus className="h-3.5 w-3.5 mr-1.5" />{logoUrl ? "Replace Logo" : "Upload Logo"}</>
              }
            </Button>
            {logoUrl && (
              <Button size="sm" variant="ghost" onClick={handleRemove}
                className="text-red-500 hover:text-red-700 hover:bg-red-50 flex items-center gap-1.5">
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
