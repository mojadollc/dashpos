"use client"

import { useEffect, useState, useRef, Suspense } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import { CheckCircle, Loader2, LogIn, ArrowRight, Star } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { useAuth } from "@/hooks/use-auth"

const LS_KEY = "pos_subscription_v2"

function SuccessContent() {
  const params = useSearchParams()
  const router = useRouter()
  const { login } = useAuth()
  const ext = params.get("ext")
  const [subData, setSubData] = useState<any>(null)
  const [activated, setActivated] = useState(false)
  const [loading, setLoading] = useState(true)
  const [autoLogging, setAutoLogging] = useState(false)
  const [isUpgrade, setIsUpgrade] = useState(false)
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!ext) { setLoading(false); return }

    // Detect upgrade: user already had pos_ext_id before coming here
    const prevExtId = localStorage.getItem("pos_ext_id")
    if (prevExtId) setIsUpgrade(true)

    // Only set pos_ext_id once payment is confirmed active (done in poll below)

    let attempts = 0
    const MAX_ATTEMPTS = 20

    const poll = async () => {
      try {
        const res = await fetch(`/api/subscription?externalId=${ext}`)
        const json = await res.json()
        const data = json.data

        if (data) {
          setSubData(data)
          if (data.storeName) { localStorage.setItem("storeName", data.storeName); window.dispatchEvent(new Event("storename")) }
          if (data.businessType) { localStorage.setItem("businessType", data.businessType); window.dispatchEvent(new Event("businesstype")) }

          if (data.status === "active") {
            setActivated(true)
            setLoading(false)

            // Only now write pos_ext_id — payment is confirmed
            localStorage.setItem("pos_ext_id", ext)
            try {
              const endDate = data.endDate ? new Date(data.endDate) : null
              localStorage.setItem(LS_KEY, JSON.stringify({
                loading: false, isActive: true,
                tier: data.tier ?? "basic",
                features: data.features ?? {},
                storeName: data.storeName ?? null,
                businessType: data.businessType ?? null,
                ownerName: data.ownerName ?? null,
                ownerEmail: data.ownerEmail ?? null,
                endDate: endDate?.toISOString() ?? null,
                externalId: ext,
              }))
            } catch {/* quota */}

            autoLoginAndRedirect(data, ext)
            return
          }
        }
      } catch {/* network */}

      attempts++
      if (attempts < MAX_ATTEMPTS) pollRef.current = setTimeout(poll, 3000)
      else setLoading(false)
    }
    poll()
    return () => { if (pollRef.current) clearTimeout(pollRef.current) }
  }, [ext])

  const autoLoginAndRedirect = async (sub: any, storeId: string) => {
    setAutoLogging(true)
    try {
      const res = await fetch(`/api/store-owner?externalId=${storeId}`)
      const json = await res.json()
      const owner = json.data
      if (owner) login(owner)

      // Upgrade: go to settings with upgrade flag so it shows the Gold toast
      const wasUpgrade = localStorage.getItem("pos_ext_id") === storeId && sub.tier !== "basic"
      setTimeout(() => {
        if (wasUpgrade || isUpgrade) {
          router.push(`/settings?upgraded=${sub.tier ?? "gold"}`)
        } else {
          router.push("/pos")
        }
      }, 2000)
    } catch (err) {
      console.error("Auto-login failed:", err)
    } finally {
      setAutoLogging(false)
    }
  }

  const ownerUsername = subData?.ownerName
    ? subData.ownerName.split(" ")[0].toLowerCase().replace(/[^a-z0-9]/g, "")
    : null

  const isGoldUpgrade = activated && (subData?.tier === "gold" || subData?.tier === "enterprise")

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md space-y-4">
        <Card>
          <CardHeader className="text-center">
            <div className={`mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full ${
              isGoldUpgrade ? "bg-yellow-100" : activated ? "bg-green-100" : "bg-yellow-100"
            }`}>
              {isGoldUpgrade
                ? <Star className="h-9 w-9 text-yellow-500 fill-yellow-400" />
                : activated
                ? <CheckCircle className="h-9 w-9 text-green-600" />
                : <Loader2 className="h-9 w-9 text-yellow-600 animate-spin" />
              }
            </div>
            <CardTitle className={`text-2xl ${
              isGoldUpgrade ? "text-yellow-700" : activated ? "text-green-700" : "text-yellow-700"
            }`}>
              {isGoldUpgrade
                ? `⭐ Welcome to ${subData?.tier?.charAt(0).toUpperCase() + subData?.tier?.slice(1)} Plan!`
                : activated ? "Payment Successful!" : "Processing Payment..."
              }
            </CardTitle>
            <CardDescription className="text-base">
              {isGoldUpgrade
                ? "Your plan has been upgraded. All Gold features are now unlocked."
                : activated
                ? "Your subscription is active. Redirecting you to your store..."
                : "Waiting for payment confirmation. This usually takes a few seconds."
              }
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading && !activated && (
              <div className="flex items-center justify-center gap-2 py-4 text-muted-foreground text-sm">
                <Loader2 className="h-4 w-4 animate-spin" /> Activating your account...
              </div>
            )}

            {activated && (
              <div className="flex items-center justify-center gap-2 py-2 text-sm font-medium" style={{ color: isGoldUpgrade ? "#b45309" : "#15803d" }}>
                <Loader2 className="h-4 w-4 animate-spin" /> {isGoldUpgrade ? "Redirecting to your account..." : "Logging you in automatically..."}
              </div>
            )}

            {isGoldUpgrade && activated && (
              <div className="rounded-xl bg-yellow-50 border border-yellow-200 px-4 py-3 space-y-1.5">
                {["E-Load (Globe, Smart, TNT…)", "Game Pins & Cable top-ups", "All premium features unlocked"].map(f => (
                  <div key={f} className="flex items-center gap-2 text-sm text-yellow-800">
                    <span className="text-yellow-500 font-bold">✓</span> {f}
                  </div>
                ))}
              </div>
            )}

            {subData && (
              <div className="rounded-lg bg-muted p-4 space-y-2 text-sm">
                <p className="font-semibold text-base">{subData.storeName}</p>
                <p className="text-muted-foreground capitalize">
                  {subData.businessType?.replace(/_/g, " ")} · {subData.tier?.toUpperCase()} Plan
                </p>
                <p className="text-xs text-muted-foreground">
                  Status: <span className={activated ? "text-green-600 font-medium" : "text-yellow-600 font-medium"}>
                    {activated ? "✓ Active" : "⏳ Pending activation"}
                  </span>
                </p>
              </div>
            )}

            {ownerUsername && !loading && !isUpgrade && (
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-3">
                <p className="font-semibold text-sm flex items-center gap-2">
                  <LogIn className="h-4 w-4 text-primary" /> Your Login Credentials
                </p>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Store ID</span>
                    <span className="font-mono font-bold text-lg tracking-widest">{ext}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">PIN</span>
                    <span className="font-mono font-medium">(check your email)</span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">⚠️ Save these credentials. Your PIN was sent to your email.</p>
              </div>
            )}

            {ext && (
              <p className="text-xs text-muted-foreground bg-muted rounded px-3 py-2 font-mono break-all text-center">Ref: {ext}</p>
            )}

            {!loading && !autoLogging && (
              <div className="flex flex-col gap-2 pt-1">
                {activated ? (
                  <Link href={isUpgrade || isGoldUpgrade ? "/settings" : "/pos"}>
                    <Button className={`w-full ${isGoldUpgrade ? "bg-yellow-500 hover:bg-yellow-600 text-white" : ""}`}>
                      <ArrowRight className="h-4 w-4 mr-2" />
                      {isGoldUpgrade ? "Go to My Account" : "Go to Your Store"}
                    </Button>
                  </Link>
                ) : (
                  <>
                    <Link href="/dashboard"><Button className="w-full"><LogIn className="h-4 w-4 mr-2" /> Login to Dashboard</Button></Link>
                    <p className="text-xs text-muted-foreground text-center">If activation is taking long, try logging in manually.</p>
                  </>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    }>
      <SuccessContent />
    </Suspense>
  )
}
