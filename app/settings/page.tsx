"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import {
  Store, MapPin, Phone, ServerCrash, Building2, Globe,
  Crown, Lock, Check, Zap, Star, ChevronRight, Settings2,
  Users, Key, GitBranch, LogOut, Info, Receipt,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { useToast } from "@/hooks/use-toast"
import { DEFAULT_STORE_NAME } from "@/components/navbar"
import { BUSINESS_TYPE_OPTIONS, getBusinessConfig, type BusinessType } from "@/lib/business-config"
import { useSubscription } from "@/hooks/use-subscription"
import { useAuth } from "@/hooks/use-auth"
import { BranchManager } from "@/components/branch-manager"
import { getStoreId } from "@/lib/store-id"
import { useRouter, useSearchParams } from "next/navigation"
import type { SubscriptionFeatures } from "@/lib/firebase/types"
import { Suspense } from "react"

const PH_REGIONS = [
  "NCR", "CAR", "Region I", "Region II", "Region III", "Region IV-A",
  "MIMAROPA", "Region V", "Region VI", "Region VII", "Region VIII",
  "Region IX", "Region X", "Region XI", "Region XII", "Region XIII", "BARMM",
]

const TIER_CONFIG: Record<string, { icon: React.ReactNode; color: string; bg: string; label: string }> = {
  basic:      { icon: <Zap className="h-4 w-4" />,   color: "text-slate-600",  bg: "bg-slate-100",  label: "Basic" },
  gold:       { icon: <Star className="h-4 w-4" />,   color: "text-yellow-600", bg: "bg-yellow-100", label: "Gold" },
  enterprise: { icon: <Crown className="h-4 w-4" />,  color: "text-purple-600", bg: "bg-purple-100", label: "Enterprise" },
}

type EditField = "name" | "address" | "phone" | "type" | "location" | null

function SettingsRow({
  icon, iconBg, label, value, onClick, href, danger,
}: {
  icon: React.ReactNode
  iconBg: string
  label: string
  value?: string
  onClick?: () => void
  href?: string
  danger?: boolean
}) {
  const inner = (
    <div className={`w-full flex items-center gap-3 px-4 py-3.5 transition-colors text-left ${danger ? "hover:bg-red-50 active:bg-red-100" : "hover:bg-muted/50 active:bg-muted"}`}>
      <div className={`p-2 rounded-xl shrink-0 ${iconBg}`}>{icon}</div>
      <div className="flex-1 min-w-0">
        <div className={`text-[13px] font-medium ${danger ? "text-destructive" : ""}`}>{label}</div>
        {value && <div className="text-[12px] text-muted-foreground truncate mt-0.5">{value}</div>}
      </div>
      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
    </div>
  )
  if (href) return <Link href={href} className="block">{inner}</Link>
  return <button className="w-full" onClick={onClick}>{inner}</button>
}

function SectionHeader({ title }: { title: string }) {
  return (
    <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-widest px-1 mb-2 mt-6 first:mt-0">
      {title}
    </p>
  )
}

function Section({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border bg-card overflow-hidden divide-y divide-border">
      {children}
    </div>
  )
}

export default function SettingsPage() {
  return (
    <Suspense>
      <SettingsContent />
    </Suspense>
  )
}

function SettingsContent() {
  const { toast } = useToast()
  const { tier, features, isActive, endDate, storeName: subStoreName } = useSubscription()
  const { user, logout } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()

  // Show Gold upgrade toast when redirected from payment success
  useEffect(() => {
    const upgraded = searchParams.get("upgraded")
    if (upgraded && upgraded !== "basic") {
      const label = upgraded.charAt(0).toUpperCase() + upgraded.slice(1)
      toast({
        title: `⭐ You're now on the ${label} Plan!`,
        description: "All premium features are now unlocked for your store.",
        duration: 6000,
      })
      // Remove param from URL without reload
      router.replace("/settings")
    }
  }, [])

  const [storeName, setStoreName] = useState(DEFAULT_STORE_NAME)
  const [storeNameInput, setStoreNameInput] = useState(DEFAULT_STORE_NAME)
  const [storeAddress, setStoreAddress] = useState("")
  const [storeAddressInput, setStoreAddressInput] = useState("")
  const [storePhone, setStorePhone] = useState("")
  const [storePhoneInput, setStorePhoneInput] = useState("")
  const [businessType, setBusinessType] = useState<BusinessType>("retail")
  const [fetchingLocation, setFetchingLocation] = useState(false)
  const [region, setRegion] = useState("")
  const [province, setProvince] = useState("")
  const [city, setCity] = useState("")
  const [barangay, setBarangay] = useState("")
  const [latitude, setLatitude] = useState<number | null>(null)
  const [longitude, setLongitude] = useState<number | null>(null)
  const [editField, setEditField] = useState<EditField>(null)

  useEffect(() => {
    const storeId = getStoreId()
    if (!storeId) return
    fetch(`/api/store-settings?storeId=${storeId}`)
      .then(r => r.json())
      .then(({ data: s }) => {
        if (!s) return
        if (s.name)      { setStoreName(s.name); setStoreNameInput(s.name) }
        if (s.address)   { setStoreAddress(s.address); setStoreAddressInput(s.address) }
        if (s.phone)     { setStorePhone(s.phone); setStorePhoneInput(s.phone) }
        if (s.businessType) setBusinessType(s.businessType as BusinessType)
        if (s.region)    setRegion(s.region)
        if (s.province)  setProvince(s.province)
        if (s.city)      setCity(s.city)
        if (s.barangay)  setBarangay(s.barangay)
        if (s.latitude != null)  setLatitude(s.latitude)
        if (s.longitude != null) setLongitude(s.longitude)
      })
  }, [])

  const saveSettings = (data: object) =>
    fetch("/api/store-settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeId: getStoreId(), ...data }),
    })

  const handleSaveStoreName = async () => {
    await saveSettings({ name: storeNameInput })
    setStoreName(storeNameInput)
    localStorage.setItem("storeName", storeNameInput)
    localStorage.removeItem("pos_subscription")
    window.dispatchEvent(new Event("storename"))
    toast({ title: "Store name updated" })
    setEditField(null)
  }

  const handleSaveStoreAddress = async () => {
    await saveSettings({ address: storeAddressInput, latitude, longitude })
    setStoreAddress(storeAddressInput)
    localStorage.removeItem("pos_subscription")
    toast({ title: "Address updated" })
    setEditField(null)
  }

  const handleSaveStorePhone = async () => {
    await saveSettings({ phone: storePhoneInput })
    setStorePhone(storePhoneInput)
    toast({ title: "Contact number updated" })
    setEditField(null)
  }

  const handleSaveBusinessType = async (type: BusinessType) => {
    setBusinessType(type)
    await saveSettings({ businessType: type })
    localStorage.setItem("businessType", type)
    localStorage.removeItem("pos_subscription")
    window.dispatchEvent(new Event("businesstype"))
    toast({ title: `Business type updated` })
    setEditField(null)
  }

  const handleSaveLocation = async () => {
    if (!region || !city) { toast({ title: "Region and City are required", variant: "destructive" }); return }
    await saveSettings({ region, province, city, barangay, latitude, longitude })
    toast({ title: "Location saved" })
    setEditField(null)
  }

  const handleFetchLocation = () => {
    if (!navigator.geolocation) { toast({ title: "Geolocation not supported", variant: "destructive" }); return }
    setFetchingLocation(true)
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        setLatitude(coords.latitude)
        setLongitude(coords.longitude)
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${coords.latitude}&lon=${coords.longitude}&format=json`)
          const data = await res.json()
          const addr = data.address ?? {}
          setStoreAddressInput(data.display_name ?? `${coords.latitude}, ${coords.longitude}`)
          if (addr.city || addr.town || addr.municipality) setCity(addr.city ?? addr.town ?? addr.municipality)
          if (addr.state) setProvince(addr.state)
          if (addr.suburb || addr.village || addr.neighbourhood) setBarangay(addr.suburb ?? addr.village ?? addr.neighbourhood)
        } catch {
          setStoreAddressInput(`${coords.latitude}, ${coords.longitude}`)
        } finally { setFetchingLocation(false) }
      },
      () => { toast({ title: "Location access denied", variant: "destructive" }); setFetchingLocation(false) }
    )
  }

  const handleClearAllData = async () => {
    if (!window.confirm("DANGER: Delete ALL data? This cannot be undone.")) return
    if (!window.confirm("SECOND CONFIRMATION: Are you absolutely sure?")) return
    try {
      const storeId = getStoreId()
      await Promise.all([
        fetch(`/api/products?storeId=${storeId}`).then(r => r.json()).then(({ data }) =>
          Promise.all((data ?? []).map((p: any) => fetch(`/api/products?id=${p.id}`, { method: "DELETE" })))
        ),
        fetch(`/api/sales?storeId=${storeId}`).then(r => r.json()).then(({ data }) =>
          Promise.all((data ?? []).map((s: any) => fetch(`/api/sales`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: s.id, status: "voided" }) })))
        ),
      ])
      toast({ title: "All data cleared", description: "Please refresh the page." })
    } catch {
      toast({ title: "Error clearing data", variant: "destructive" })
    }
  }

  const handleLogout = () => {
    logout()
    router.push("/login")
  }

  const daysLeft = endDate ? Math.max(0, Math.ceil((endDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))) : null
  const tierCfg = TIER_CONFIG[tier || "basic"] || TIER_CONFIG.basic
  const cfg = getBusinessConfig(businessType)

  return (
    <div className="min-h-screen bg-[oklch(0.97_0.008_90)]">
      {/* Header */}
      <div className="sticky top-0 z-40 bg-background/80 backdrop-blur border-b">
        <div className="max-w-lg mx-auto px-4 py-3">
          <h1 className="text-[17px] font-bold tracking-tight">Settings</h1>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-4 pb-28 space-y-1">

        {/* ── Account ── */}
        <SectionHeader title="Account" />
        <Section>
          {/* Subscription status */}
          <div className="flex items-center gap-3 px-4 py-3.5">
            <div className={`p-2 rounded-xl shrink-0 ${tierCfg.bg} ${tierCfg.color}`}>{tierCfg.icon}</div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium">{tierCfg.label} Plan</div>
              <div className="text-[12px] text-muted-foreground">
                {isActive
                  ? daysLeft !== null ? `${daysLeft} days remaining` : "Active"
                  : "Subscription expired"}
              </div>
            </div>
            <Link href="/subscription">
              <Button size="sm" variant="outline" className="h-7 text-[11px] rounded-lg px-2.5">
                {isActive ? "Manage" : "Renew"}
              </Button>
            </Link>
          </div>

          {/* Logged in as */}
          <div className="flex items-center gap-3 px-4 py-3.5">
            <div className="p-2 rounded-xl shrink-0 bg-violet-100">
              <Lock className="h-4 w-4 text-violet-600" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium">Logged in as</div>
              <div className="text-[12px] text-muted-foreground truncate">
                {user?.name} · <span className="capitalize">{user?.role}</span>
              </div>
            </div>
          </div>

          {/* Sign out */}
          <button
            className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-muted/50 active:bg-muted transition-colors text-left"
            onClick={handleLogout}
          >
            <div className="p-2 rounded-xl shrink-0 bg-slate-100">
              <LogOut className="h-4 w-4 text-slate-600" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium">Sign Out</div>
              <div className="text-[12px] text-muted-foreground">Log out of this device</div>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
          </button>
        </Section>

        {/* ── Store ── */}
        <SectionHeader title="Store" />
        <Section>
          <SettingsRow
            icon={<Store className="h-4 w-4 text-blue-600" />}
            iconBg="bg-blue-100"
            label="Store Name"
            value={storeName}
            onClick={() => setEditField("name")}
          />
          <SettingsRow
            icon={<Phone className="h-4 w-4 text-purple-600" />}
            iconBg="bg-purple-100"
            label="Contact Number"
            value={storePhone || "Not set"}
            onClick={() => setEditField("phone")}
          />
          <SettingsRow
            icon={<MapPin className="h-4 w-4 text-green-600" />}
            iconBg="bg-green-100"
            label="Address"
            value={storeAddress || "Not set"}
            onClick={() => setEditField("address")}
          />
          <SettingsRow
            icon={<Building2 className="h-4 w-4 text-yellow-600" />}
            iconBg="bg-yellow-100"
            label="Business Type"
            value={cfg.label}
            onClick={() => setEditField("type")}
          />
          <SettingsRow
            icon={<Receipt className="h-4 w-4 text-orange-600" />}
            iconBg="bg-orange-100"
            label="Receipt Settings"
            value="Store name, address, phone on receipts"
            onClick={() => setEditField("name")}
          />
        </Section>

        {/* ── Team ── */}
        <SectionHeader title="Team" />
        <Section>
          <SettingsRow
            icon={<Users className="h-4 w-4 text-indigo-600" />}
            iconBg="bg-indigo-100"
            label="Manage Users"
            value="Add cashiers, sub-admins and set PINs"
            href="/users"
          />
          <SettingsRow
            icon={<GitBranch className="h-4 w-4 text-cyan-600" />}
            iconBg="bg-cyan-100"
            label="Branches"
            value="Manage store branches"
            onClick={() => {}}
          />
        </Section>

        {/* Branch Manager inline */}
        <div className="rounded-2xl border bg-card overflow-hidden">
          <BranchManager />
        </div>

        {/* ── Market Intelligence (conditional) ── */}
        {features.marketIntelligence && (
          <>
            <SectionHeader title="Market Intelligence" />
            <Section>
              <SettingsRow
                icon={<Globe className="h-4 w-4 text-teal-600" />}
                iconBg="bg-teal-100"
                label="Store Location"
                value={city && region ? `${city}, ${region}` : "Not set"}
                onClick={() => setEditField("location")}
              />
            </Section>
          </>
        )}

        {/* ── About ── */}
        <SectionHeader title="About" />
        <Section>
          <div className="flex items-center gap-3 px-4 py-3.5">
            <div className="p-2 rounded-xl shrink-0 bg-slate-100">
              <Info className="h-4 w-4 text-slate-600" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium">Payroo POS</div>
              <div className="text-[12px] text-muted-foreground">Built by MOJADOO · Store ID: {getStoreId() || "—"}</div>
            </div>
          </div>
        </Section>

        {/* ── Danger Zone ── */}
        <SectionHeader title="Danger Zone" />
        <div className="rounded-2xl border border-destructive/20 bg-card overflow-hidden">
          <SettingsRow
            icon={<ServerCrash className="h-4 w-4 text-red-600" />}
            iconBg="bg-red-100"
            label="Clear All Data"
            value="Delete all products, sales & transactions"
            onClick={handleClearAllData}
            danger
          />
        </div>

      </div>

      {/* ── Dialogs ── */}

      <Dialog open={editField === "name"} onOpenChange={o => !o && setEditField(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Store Name</DialogTitle>
            <DialogDescription>Appears in your navbar and on receipts</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 pt-1">
            <Input value={storeNameInput} onChange={e => setStoreNameInput(e.target.value)} placeholder="Enter store name" className="h-11" />
            <Button onClick={handleSaveStoreName} disabled={!storeNameInput.trim() || storeNameInput === storeName} className="w-full h-11">Save</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={editField === "phone"} onOpenChange={o => !o && setEditField(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Contact Number</DialogTitle>
            <DialogDescription>Printed on receipts</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 pt-1">
            <Input value={storePhoneInput} onChange={e => setStorePhoneInput(e.target.value)} placeholder="09XX-XXX-XXXX" type="tel" className="h-11" />
            <Button onClick={handleSaveStorePhone} disabled={!storePhoneInput.trim() || storePhoneInput === storePhone} className="w-full h-11">Save</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={editField === "address"} onOpenChange={o => !o && setEditField(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Store Address</DialogTitle>
            <DialogDescription>Used on receipts and reports</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 pt-1">
            <Input value={storeAddressInput} onChange={e => setStoreAddressInput(e.target.value)} placeholder="Enter address" className="h-11" />
            <Button variant="outline" onClick={handleFetchLocation} disabled={fetchingLocation} className="w-full h-9 gap-1.5 text-[13px]">
              <MapPin className="h-3.5 w-3.5" /> {fetchingLocation ? "Detecting…" : "Use My Location"}
            </Button>
            {latitude && longitude && (
              <p className="text-[11px] text-muted-foreground bg-muted/50 rounded-lg px-3 py-2">
                📍 {latitude.toFixed(6)}, {longitude.toFixed(6)}
              </p>
            )}
            <Button onClick={handleSaveStoreAddress} disabled={!storeAddressInput.trim()} className="w-full h-11">Save</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={editField === "type"} onOpenChange={o => !o && setEditField(null)}>
        <DialogContent className="max-w-sm max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Business Type</DialogTitle>
            <DialogDescription>Choose what best describes your store</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 pt-1">
            {BUSINESS_TYPE_OPTIONS.map(opt => (
              <button
                key={opt.value}
                onClick={() => handleSaveBusinessType(opt.value as BusinessType)}
                className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition-all active:scale-[0.98] ${
                  businessType === opt.value ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"
                }`}
              >
                <div>
                  <div className="text-[13px] font-medium">{opt.label}</div>
                  <div className="text-[11px] text-muted-foreground">{opt.description}</div>
                </div>
                {businessType === opt.value && <Check className="h-4 w-4 text-primary shrink-0" />}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={editField === "location"} onOpenChange={o => !o && setEditField(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Store Location</DialogTitle>
            <DialogDescription>Used for market intelligence data</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-[11px]">Region *</Label>
                <select value={region} onChange={e => setRegion(e.target.value)} className="w-full h-9 rounded-lg border px-2 text-[13px]">
                  <option value="">Select</option>
                  {PH_REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Province</Label>
                <Input value={province} onChange={e => setProvince(e.target.value)} className="h-9 text-[13px]" placeholder="e.g. Cebu" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-[11px]">City *</Label>
                <Input value={city} onChange={e => setCity(e.target.value)} className="h-9 text-[13px]" placeholder="e.g. Cebu City" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Barangay</Label>
                <Input value={barangay} onChange={e => setBarangay(e.target.value)} className="h-9 text-[13px]" placeholder="e.g. Lahug" />
              </div>
            </div>
            {latitude && longitude && (
              <p className="text-[11px] text-muted-foreground bg-muted/50 rounded-lg px-3 py-2">
                📍 {latitude.toFixed(6)}, {longitude.toFixed(6)}
              </p>
            )}
            <Button onClick={handleSaveLocation} disabled={!region || !city} className="w-full h-11">Save Location</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
