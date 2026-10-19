"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { useAuth } from "@/hooks/use-auth"
import { buildSession, setSession, clearSession } from "@/lib/pos-session"
import { useAppLogo } from "@/hooks/use-app-logo"

type Step = "identifier" | "pin" | "forgot"
type LoginMode = "owner" | "staff"

export default function LoginPage() {
  const { toast } = useToast()
  const { login } = useAuth()
  const appLogo = useAppLogo()

  const [step, setStep] = useState<Step>("identifier")
  const [loginMode, setLoginMode] = useState<LoginMode>("owner")
  const [identifier, setIdentifier] = useState("")
  const [username, setUsername] = useState("")
  const [pin, setPin] = useState("")
  const [loading, setLoading] = useState(false)
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [resetEmail, setResetEmail] = useState("")
  const [resetSent, setResetSent] = useState(false)

  const handleForgotPin = async () => {
    if (!resetEmail.trim()) return
    setLoading(true)
    try {
      const res = await fetch("/api/reset-owner-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmail.trim() }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast({ title: "Failed", description: data.error || "Could not send reset email.", variant: "destructive" })
        return
      }
      setResetSent(true)
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }

  const handleStaffSubmit = async (pinValue: string) => {
    if (!username.trim() || pinValue.length !== 6) return
    setLoading(true)
    try {
      const res = await fetch("/api/auth/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), pin: pinValue }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast({ title: "Login failed", description: data.error || "Check your credentials.", variant: "destructive" })
        setPin("")
        return
      }
      const { user } = data
      const storeId = user.externalId
      clearSession()
      try {
        const subRes = await fetch(`/api/subscription?externalId=${storeId}`)
        const subJson = await subRes.json()
        if (subJson.data) setSession(buildSession(storeId, subJson.data))
        else { localStorage.setItem("pos_ext_id", storeId); localStorage.setItem("pos_main_ext_id", storeId) }
      } catch {
        localStorage.setItem("pos_ext_id", storeId)
        localStorage.setItem("pos_main_ext_id", storeId)
      }
      if (user.updatedAt) localStorage.setItem("pos_auth_ts", String(new Date(user.updatedAt).getTime()))
      login(user)
      window.location.href = "/pos"
    } catch (err: any) {
      toast({ title: "Login failed", description: err.message, variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (pinValue: string) => {
    if (!identifier.trim() || pinValue.length !== 6) return
    setLoading(true)
    try {
      const res = await fetch("/api/auth/owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: identifier.trim(), pin: pinValue }),
      })
      const data = await res.json()

      if (!res.ok) {
        toast({ title: "Login failed", description: data.error || "Check your credentials.", variant: "destructive" })
        setPin("")
        return
      }

      const { user } = data
      const storeId = user.externalId

      clearSession()
      try {
        const subRes = await fetch(`/api/subscription?externalId=${storeId}`)
        const subJson = await subRes.json()
        if (subJson.data) {
          setSession(buildSession(storeId, subJson.data))
        } else {
          localStorage.setItem("pos_ext_id", storeId)
          localStorage.setItem("pos_main_ext_id", storeId)
        }
      } catch {
        localStorage.setItem("pos_ext_id", storeId)
        localStorage.setItem("pos_main_ext_id", storeId)
      }

      if (user.updatedAt) localStorage.setItem("pos_auth_ts", String(new Date(user.updatedAt).getTime()))
      login(user)
      window.location.href = "/pos"
    } catch (err: any) {
      toast({ title: "Login failed", description: err.message, variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }

  const pressKey = (key: string) => {
    setActiveKey(key)
    setTimeout(() => setActiveKey(null), 120)
    if (key === "⌫") {
      setPin(v => v.slice(0, -1))
    } else if (pin.length < 6) {
      const next = pin + key
      setPin(next)
      if (next.length === 6) setTimeout(() => loginMode === "staff" ? handleStaffSubmit(next) : handleSubmit(next), 200)
    }
  }

  const numpadKeys = ["1","2","3","4","5","6","7","8","9","","0","⌫"]
  const isIdentifierReady = identifier.trim().length >= 4

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "rgb(243, 234, 214)" }}>
      <div className="w-full max-w-[410px] min-h-screen flex flex-col px-6 pt-14 pb-8">

        {/* Mode tabs */}
        <div className="flex bg-amber-900/10 rounded-2xl p-1 mb-8">
          <button
            type="button"
            className={`flex-1 h-10 rounded-xl text-[13px] font-bold transition-all ${
              loginMode === "owner" ? "bg-amber-900 text-amber-50 shadow" : "text-amber-900/60"
            }`}
            onClick={() => { setLoginMode("owner"); setStep("identifier"); setPin(""); setUsername("") }}
          >
            Owner
          </button>
          <button
            type="button"
            className={`flex-1 h-10 rounded-xl text-[13px] font-bold transition-all ${
              loginMode === "staff" ? "bg-amber-900 text-amber-50 shadow" : "text-amber-900/60"
            }`}
            onClick={() => { setLoginMode("staff"); setStep("identifier"); setPin(""); setIdentifier("") }}
          >
            Staff / Cashier
          </button>
        </div>

        {/* Logo */}
        <div className="mb-8">
          <div className="h-12 w-12 rounded-2xl bg-amber-900/10 flex items-center justify-center mb-6">
            <img src={appLogo} alt="Payroo" className="h-8 w-8 rounded-xl" />
          </div>
          <p className="text-[13px] font-semibold text-amber-900/50 uppercase tracking-widest mb-1">Payroo POS</p>
          <h1 className="text-[28px] font-black text-amber-950 leading-tight tracking-tight">
            {step === "forgot" ? "Reset PIN" : step === "pin" ? "Enter your PIN" : loginMode === "staff" ? "Staff Login" : "Kumusta! 👋"}
          </h1>
          <p className="text-[14px] text-amber-900/60 mt-1">
            {step === "forgot" ? "We'll email you a new PIN" : step === "pin" ? (loginMode === "staff" ? username : identifier) : loginMode === "staff" ? "Sign in with your username" : "Sign in to your store"}
          </p>
        </div>

        {/* Step indicator */}
        <div className="flex items-center gap-2 mb-8">
          <div className={`h-1.5 rounded-full flex-1 transition-all ${step === "identifier" ? "bg-amber-900" : "bg-amber-900/30"}`} />
          <div className={`h-1.5 rounded-full flex-1 transition-all ${step === "pin" ? "bg-amber-900" : "bg-amber-900/20"}`} />
        </div>

        {/* Input display */}
        <div className="mb-8">
          {step === "identifier" ? (
            <div>
              <p className="text-[11px] font-bold text-amber-900/50 uppercase tracking-widest mb-3">
                {loginMode === "staff" ? "Username" : "Store ID or Email"}
              </p>
              <input
                type="text"
                autoFocus
                value={loginMode === "staff" ? username : identifier}
                onChange={e => loginMode === "staff" ? setUsername(e.target.value.toLowerCase().replace(/\s/g, "")) : setIdentifier(e.target.value)}
                onKeyDown={e => e.key === "Enter" && (loginMode === "staff" ? username.trim().length >= 2 : isIdentifierReady) && setStep("pin")}
                placeholder={loginMode === "staff" ? "e.g. maria" : "123456 or your@email.com"}
                className="w-full h-14 rounded-2xl bg-white/60 border border-amber-900/20 px-4 text-[16px] font-semibold text-amber-950 placeholder:text-amber-900/30 focus:outline-none focus:border-amber-900/50 focus:bg-white/80"
              />
              {loginMode === "staff" && <p className="text-[12px] text-amber-900/50 mt-2">Enter the username set by your store owner</p>}
            </div>
          ) : (
            <div>
              <p className="text-[11px] font-bold text-amber-900/50 uppercase tracking-widest mb-3">6-Digit PIN</p>
              <div className="flex items-center justify-center gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className={`rounded-full transition-all duration-150 ${
                      i < pin.length
                        ? "h-4 w-4 bg-amber-900 shadow-md"
                        : i === pin.length
                        ? "h-3.5 w-3.5 bg-amber-900/20 border-2 border-amber-900/50"
                        : "h-3 w-3 bg-amber-900/15"
                    }`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Numpad — only for PIN step */}
        {step === "pin" && (
          <div className="grid grid-cols-3 gap-3 mb-6">
            {numpadKeys.map((key, i) => (
              key === "" ? (
                <div key={i} />
              ) : (
                <button
                  key={i}
                  type="button"
                  disabled={loading}
                  onPointerDown={() => pressKey(key)}
                  className={`h-16 rounded-2xl text-[22px] font-bold transition-all duration-100 select-none active:scale-95 ${
                    key === "⌫"
                      ? "bg-amber-900/10 text-amber-900/60 text-[18px]"
                      : activeKey === key
                      ? "bg-amber-900 text-amber-50 shadow-lg scale-95"
                      : "bg-white/60 text-amber-950 shadow-sm hover:bg-white/80"
                  }`}
                  style={{ WebkitTapHighlightColor: "transparent" }}
                >
                  {key}
                </button>
              )
            ))}
          </div>
        )}

        {/* Forgot PIN step */}
        {step === "forgot" && (
          <div className="mb-6 space-y-4">
            {resetSent ? (
              <div className="rounded-2xl bg-green-50 border border-green-200 p-5 text-center space-y-2">
                <p className="text-2xl">📧</p>
                <p className="font-bold text-green-800">Check your email!</p>
                <p className="text-[13px] text-green-700">A new temporary PIN has been sent to <strong>{resetEmail}</strong>. Use it to log in, then change your PIN in User Management.</p>
                <button
                  type="button"
                  className="mt-2 text-[13px] text-amber-900/60 font-semibold underline"
                  onClick={() => { setStep("identifier"); setResetSent(false); setResetEmail("") }}
                >
                  Back to login
                </button>
              </div>
            ) : (
              <>
                <p className="text-[13px] text-amber-900/60">Enter the email address registered to your store. We'll send you a new temporary PIN.</p>
                <input
                  type="email"
                  autoFocus
                  value={resetEmail}
                  onChange={e => setResetEmail(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleForgotPin()}
                  placeholder="your@email.com"
                  className="w-full h-14 rounded-2xl bg-white/60 border border-amber-900/20 px-4 text-[16px] font-semibold text-amber-950 placeholder:text-amber-900/30 focus:outline-none focus:border-amber-900/50 focus:bg-white/80"
                />
              </>
            )}
          </div>
        )}

        {/* Action button */}
        {step === "identifier" ? (
          <Button
            size="lg"
            className="w-full h-14 text-[16px] font-bold rounded-2xl shadow-md bg-amber-900 hover:bg-amber-800 text-amber-50 border-0"
            disabled={(loginMode === "staff" ? username.trim().length < 2 : !isIdentifierReady) || loading}
            onClick={() => setStep("pin")}
          >
            Next →
          </Button>
        ) : step === "forgot" && !resetSent ? (
          <Button
            size="lg"
            className="w-full h-14 text-[16px] font-bold rounded-2xl shadow-md bg-amber-900 hover:bg-amber-800 text-amber-50 border-0"
            disabled={!resetEmail.trim() || loading}
            onClick={handleForgotPin}
          >
            {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Sending…</> : "Send Reset PIN 📧"}
          </Button>
        ) : step === "pin" ? (
          <Button
            size="lg"
            className="w-full h-14 text-[16px] font-bold rounded-2xl shadow-md bg-amber-900 hover:bg-amber-800 text-amber-50 border-0"
            disabled={pin.length !== 6 || loading}
            onClick={() => loginMode === "staff" ? handleStaffSubmit(pin) : handleSubmit(pin)}
          >
            {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Signing in…</> : "Sign in"}
          </Button>
        ) : null}

        {/* Footer */}
        <div className="mt-4 flex items-center justify-between">
          {step === "pin" ? (
            <button
              type="button"
              className="text-[13px] text-amber-900/50 font-medium"
              onClick={() => { setStep("identifier"); setPin("") }}
            >
              ← Back
            </button>
          ) : step === "forgot" ? (
            <button
              type="button"
              className="text-[13px] text-amber-900/50 font-medium"
              onClick={() => { setStep("identifier"); setPin("") }}
            >
              ← Back
            </button>
          ) : (
            <Link href="/register" className="text-[13px] text-amber-900/60 font-semibold underline underline-offset-2">
              New store? Register
            </Link>
          )}
          {step !== "forgot" && loginMode === "owner" && (
            <button
              type="button"
              className="text-[13px] text-amber-900/60 font-semibold underline underline-offset-2"
              onClick={() => { setStep("forgot"); setPin("") }}
            >
              Forgot PIN?
            </button>
          )}
        </div>

      </div>
    </div>
  )
}
