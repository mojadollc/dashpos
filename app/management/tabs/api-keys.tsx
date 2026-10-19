"use client"

import { useState, useEffect, useRef } from "react"
import { Eye, EyeOff, Save, RefreshCw, CheckCircle2, AlertCircle, ExternalLink, Key, Mail, Zap, CreditCard, Settings2, ImagePlus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"

interface KeyField {
  key: string
  label: string
  placeholder: string
  secret?: boolean
  hint?: string
  link?: string
}

interface Section {
  id: string
  title: string
  description: string
  icon: React.ElementType
  color: string
  fields: KeyField[]
}

const SECTIONS: Section[] = [
  {
    id: "paymongo",
    title: "PayMongo",
    description: "Used for Send Funds & QRPh disbursements",
    icon: Zap,
    color: "text-rose-600 bg-rose-50",
    fields: [
      { key: "paymongo_secret_key",     label: "Secret Key",           placeholder: "sk_live_...",              secret: true,  hint: "Live key required for Send Money. Never expose to client.", link: "https://dashboard.paymongo.com/developers" },
      { key: "paymongo_public_key",     label: "Public Key",           placeholder: "pk_live_...",              secret: false, hint: "Safe to use in frontend.", link: "https://dashboard.paymongo.com/developers" },
      { key: "paymongo_wallet_account", label: "Wallet Account Number", placeholder: "e.g. 09XXXXXXXXX or account no.", secret: false, hint: "Your PayMongo wallet account number (source of transfers). Find it in your PayMongo Dashboard." },
      { key: "paymongo_wallet_name",    label: "Wallet Account Name",  placeholder: "e.g. MOJADOO ECOMM ONLINE SHOP",  secret: false, hint: "Your registered business name on PayMongo." },
    ],
  },
  {
    id: "xendit",
    title: "Xendit",
    description: "Used for disbursements and invoice payments",
    icon: CreditCard,
    color: "text-blue-600 bg-blue-50",
    fields: [
      { key: "xendit_secret_key",    label: "Secret Key",     placeholder: "xnd_production_...", secret: true,  hint: "Required for payouts and disbursements.", link: "https://dashboard.xendit.co/settings/developers" },
      { key: "xendit_webhook_token", label: "Webhook Token",  placeholder: "your_webhook_token", secret: true,  hint: "Used to verify incoming webhook events." },
    ],
  },
  {
    id: "hitpay",
    title: "HitPay",
    description: "Alternative payout provider",
    icon: CreditCard,
    color: "text-indigo-600 bg-indigo-50",
    fields: [
      { key: "hitpay_api_key", label: "API Key",  placeholder: "your_hitpay_api_key", secret: true, hint: "Requires Transfers feature enabled on your account.", link: "https://dashboard.hit-pay.com/settings" },
      { key: "hitpay_api_url", label: "API URL",  placeholder: "https://api.hit-pay.com/v1", secret: false, hint: "Use sandbox URL for testing: https://api.sandbox.hit-pay.com/v1" },
    ],
  },
  {
    id: "email",
    title: "Email (SMTP)",
    description: "Used for welcome emails, expiry notices, and follow-ups",
    icon: Mail,
    color: "text-emerald-600 bg-emerald-50",
    fields: [
      { key: "smtp_user", label: "Gmail Address", placeholder: "your@gmail.com",       secret: false, hint: "Gmail account used to send emails." },
      { key: "smtp_pass", label: "App Password",  placeholder: "xxxx xxxx xxxx xxxx",  secret: true,  hint: "Generate at myaccount.google.com → Security → App Passwords.", link: "https://myaccount.google.com/apppasswords" },
    ],
  },
]

function SecretInput({ value, onChange, placeholder, disabled }: {
  value: string; onChange: (v: string) => void; placeholder: string; disabled?: boolean
}) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input
        type={show ? "text" : "password"}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="pr-10 font-mono text-sm"
      />
      <button
        type="button"
        onClick={() => setShow(s => !s)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  )
}

export function ApiKeysTab() {
  const { toast } = useToast()
  const [values, setValues] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<string | null>(null)
  const [saved, setSaved] = useState<Record<string, boolean>>({})
  const [payoutProvider, setPayoutProvider] = useState("paymongo")
  const [logoUrl, setLogoUrl] = useState<string>("")
  const [logoUploading, setLogoUploading] = useState(false)
  const logoInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch("/api/management/api-keys")
      .then(r => r.json())
      .then(d => {
        setValues(d.data ?? {})
        setPayoutProvider(d.data?.payout_provider ?? "paymongo")
        setLogoUrl(d.data?.app_logo_url ?? "")
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const handleLogoUpload = async (file: File) => {
    setLogoUploading(true)
    try {
      const form = new FormData()
      form.append("file", file)
      form.append("productId", "admin_logo")
      const res = await fetch("/api/upload", { method: "POST", body: form })
      if (!res.ok) throw new Error("Upload failed")
      const { url } = await res.json()
      setLogoUrl(url)
      await fetch("/api/management/api-keys", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ app_logo_url: url }),
      })
      toast({ title: "✅ Logo uploaded" })
    } catch {
      toast({ title: "Failed to upload logo", variant: "destructive" })
    } finally {
      setLogoUploading(false)
    }
  }

  const handleLogoRemove = async () => {
    setLogoUrl("")
    await fetch("/api/management/api-keys", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app_logo_url: "" }),
    })
    toast({ title: "Logo removed" })
  }

  const set = (key: string, val: string) => setValues(v => ({ ...v, [key]: val }))

  const saveSection = async (sectionId: string, keys: string[]) => {
    setSaving(sectionId)
    const payload: Record<string, string> = {}
    keys.forEach(k => { payload[k] = values[k] ?? "" })
    try {
      const res = await fetch("/api/management/api-keys", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error()
      setSaved(s => ({ ...s, [sectionId]: true }))
      setTimeout(() => setSaved(s => ({ ...s, [sectionId]: false })), 3000)
      toast({ title: "✅ Keys saved", description: "Keys saved permanently. No restart needed." })
    } catch {
      toast({ title: "Failed to save", variant: "destructive" })
    } finally {
      setSaving(null)
    }
  }

  const savePayoutProvider = async () => {
    setSaving("provider")
    try {
      await fetch("/api/management/api-keys", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payout_provider: payoutProvider }),
      })
      setSaved(s => ({ ...s, provider: true }))
      setTimeout(() => setSaved(s => ({ ...s, provider: false })), 3000)
      toast({ title: "Payout provider updated" })
    } catch {
      toast({ title: "Failed to save", variant: "destructive" })
    } finally {
      setSaving(null)
    }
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
      {/* Header */}
      <div>
        <h2 className="text-base font-semibold text-slate-900">Payment & Integration Keys</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Configure API keys for payment providers and email. Keys are stored securely and never exposed to clients.
        </p>
      </div>

      {/* Branding / Logo */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b bg-slate-50 flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg text-violet-600 bg-violet-50 flex items-center justify-center">
            <ImagePlus className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">App Logo</p>
            <p className="text-xs text-slate-500">Displayed in the admin panel and receipts</p>
          </div>
        </div>
        <div className="p-5 flex items-center gap-5">
          <div className="h-20 w-20 rounded-xl border-2 border-dashed border-slate-200 flex items-center justify-center bg-slate-50 shrink-0 overflow-hidden">
            {logoUrl ? (
              <img src={logoUrl} alt="App logo" className="h-full w-full object-contain" />
            ) : (
              <ImagePlus className="h-7 w-7 text-slate-300" />
            )}
          </div>
          <div className="space-y-2">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleLogoUpload(f) }}
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => logoInputRef.current?.click()}
              disabled={logoUploading}
              className="border-slate-200"
            >
              {logoUploading
                ? <><RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" />Uploading...</>
                : <><ImagePlus className="h-3.5 w-3.5 mr-1.5" />{logoUrl ? "Replace Logo" : "Upload Logo"}</>
              }
            </Button>
            {logoUrl && (
              <Button size="sm" variant="ghost" onClick={handleLogoRemove} className="text-red-500 hover:text-red-700 hover:bg-red-50 flex items-center gap-1.5">
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </Button>
            )}
            <p className="text-xs text-slate-400">PNG, JPG, WebP — max 5 MB. Converted to WebP automatically.</p>
          </div>
        </div>
      </div>

      {/* Payout Provider Selector */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b bg-slate-50 flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg text-slate-600 bg-slate-100 flex items-center justify-center">
            <Settings2 className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">Active Payout Provider</p>
            <p className="text-xs text-slate-500">Which provider handles Send Funds disbursements</p>
          </div>
        </div>
        <div className="p-5">
          <div className="grid grid-cols-3 gap-3 mb-4">
            {[
              { id: "paymongo", label: "PayMongo", badge: "Recommended", color: "border-rose-500 bg-rose-50 text-rose-700" },
              { id: "xendit",   label: "Xendit",   badge: null,          color: "border-blue-500 bg-blue-50 text-blue-700" },
              { id: "hitpay",   label: "HitPay",   badge: null,          color: "border-indigo-500 bg-indigo-50 text-indigo-700" },
            ].map(p => (
              <button
                key={p.id}
                onClick={() => setPayoutProvider(p.id)}
                className={`relative flex flex-col items-center justify-center gap-1 py-4 rounded-xl border-2 text-sm font-semibold transition-all ${
                  payoutProvider === p.id ? p.color + " shadow-sm" : "border-slate-200 text-slate-500 hover:border-slate-300"
                }`}
              >
                {p.badge && (
                  <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-[10px] font-bold bg-rose-500 text-white px-2 py-0.5 rounded-full whitespace-nowrap">
                    {p.badge}
                  </span>
                )}
                {p.label}
              </button>
            ))}
          </div>
          <Button size="sm" onClick={savePayoutProvider} disabled={saving === "provider"} className="bg-slate-900 hover:bg-slate-800 text-white">
            {saving === "provider" ? <RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : saved.provider ? <CheckCircle2 className="h-3.5 w-3.5 mr-1.5 text-green-400" /> : <Save className="h-3.5 w-3.5 mr-1.5" />}
            {saved.provider ? "Saved!" : "Save Provider"}
          </Button>
        </div>
      </div>

      {/* Key sections */}
      {SECTIONS.map(section => {
        const Icon = section.icon
        const isSaving = saving === section.id
        const isSaved  = saved[section.id]
        return (
          <div key={section.id} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            {/* Section header */}
            <div className="px-5 py-4 border-b bg-slate-50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${section.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{section.title}</p>
                  <p className="text-xs text-slate-500">{section.description}</p>
                </div>
              </div>
              <Button
                size="sm"
                onClick={() => saveSection(section.id, section.fields.map(f => f.key))}
                disabled={isSaving}
                className={isSaved ? "bg-green-600 hover:bg-green-700 text-white" : "bg-slate-900 hover:bg-slate-800 text-white"}
              >
                {isSaving
                  ? <><RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" />Saving...</>
                  : isSaved
                  ? <><CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />Saved!</>
                  : <><Save className="h-3.5 w-3.5 mr-1.5" />Save</>
                }
              </Button>
            </div>

            {/* Fields */}
            <div className="p-5 space-y-4">
              {section.fields.map(field => (
                <div key={field.key} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                      {field.secret && <Key className="h-3 w-3 text-slate-400" />}
                      {field.label}
                    </Label>
                    {field.link && (
                      <a href={field.link} target="_blank" rel="noopener noreferrer"
                        className="text-xs text-blue-500 hover:text-blue-700 flex items-center gap-1">
                        Get key <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  {field.secret ? (
                    <SecretInput
                      value={values[field.key] ?? ""}
                      onChange={v => set(field.key, v)}
                      placeholder={field.placeholder}
                    />
                  ) : (
                    <Input
                      value={values[field.key] ?? ""}
                      onChange={e => set(field.key, e.target.value)}
                      placeholder={field.placeholder}
                      className="font-mono text-sm"
                    />
                  )}
                  {field.hint && (
                    <p className="text-xs text-slate-400 flex items-start gap-1">
                      <AlertCircle className="h-3 w-3 mt-0.5 shrink-0" />
                      {field.hint}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )
      })}

      {/* Info banner */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl px-5 py-4 flex gap-3">
        <AlertCircle className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
        <div className="text-xs text-blue-800 space-y-1">
          <p className="font-semibold">Keys are saved permanently</p>
          <p>Changes are written directly to the <code className="bg-blue-100 px-1 rounded">.env</code> file and take effect immediately — no server restart required.</p>
        </div>
      </div>
    </div>
  )
}
