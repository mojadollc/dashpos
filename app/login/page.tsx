"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Loader2, Building2, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { useAuth } from "@/hooks/use-auth"
import { buildSession, setSession, clearSession } from "@/lib/pos-session"
import { useAppLogo } from "@/hooks/use-app-logo"

const PIN_LENGTH = 4

type Step = "identifier" | "pin" | "branch" | "forgot"
type LoginMode = "owner" | "staff"

interface Branch {
  id: string
  branchExternalId: string
  branchName: string
  address?: string
}

export default function LoginPage() {
  const { login } = useAuth()
  const { toast: showToast } = useToast()
  const appLogo = useAppLogo()

  const [step, setStep]           = useState<Step>("identifier")
  const [loginMode, setLoginMode] = useState<LoginMode>("owner")
  const [identifier, setIdentifier] = useState("")
  const [username, setUsername]   = useState("")
  const [pin, setPin]             = useState("")
  const [loading, setLoading]     = useState(false)
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [resetEmail, setResetEmail] = useState("")
  const [resetSent, setResetSent] = useState(false)

  // Branch picker state
  const [branches, setBranches]         = useState<Branch[]>([])
  const [pendingUser, setPendingUser]   = useState<any>(null)
  const [pendingToken, setPendingToken] = useState<string>("")
  const [pendingMainId, setPendingMainId] = useState<string>("")

  const resetMode = (mode: LoginMode) => {
    setLoginMode(mode)
    setStep("identifier")
    setPin("")
    setUsername("")
    setIdentifier("")
    setBranches([])
    setPendingUser(null)
    setPendingToken("")
  }

  // ── Forgot PIN ──────────────────────────────────────────────────────────────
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
        showToast({ title: "Failed", description: data.error || "Could not send reset email.", variant: "destructive" })
        return
      }
      setResetSent(true)
    } catch (err: any) {
      showToast({ title: "Error", description: err.message, variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }

  // ── Finalize login after branch is chosen (or skipped) ─────────────────────
  const finalizeLogin = async (user: any, token: string, storeId: string, mainStoreId: string) => {
    clearSession()
    try {
      const subRes = await fetch(`/api/subscription?externalId=${storeId}`)
      const subJson = await subRes.json()
      if (subJson.data) setSession(buildSession(storeId, subJson.data))
      else setSession(buildSession(storeId, { externalId: storeId, storeName: user.name ?? "", tier: "basic", status: "active", features: {} }))
    } catch {
      setSession(buildSession(storeId, { externalId: storeId, storeName: user.name ?? "", tier: "basic", status: "active", features: {} }))
    }
    login(user, token)
    window.location.href = "/pos"
  }

  // ── Branch selected ─────────────────────────────────────────────────────────
  const handleBranchSelect = async (branch: Branch) => {
    if (!pendingUser || !pendingToken) return
    setLoading(true)
    try {
      // Record shift for the chosen branch
      await fetch("/api/cashier-shifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId:      pendingUser.id,
          userName:    pendingUser.name,
          storeId:     branch.branchExternalId,
          mainStoreId: pendingMainId,
        }),
      }).catch(() => {})
      await finalizeLogin(pendingUser, pendingToken, branch.branchExternalId, pendingMainId)
    } finally {
      setLoading(false)
    }
  }

  // ── Staff / Cashier login ───────────────────────────────────────────────────
  const handleStaffSubmit = async (pinValue: string) => {
    if (!username.trim() || pinValue.length !== PIN_LENGTH) return
    setLoading(true)
    try {
      const res = await fetch("/api/auth/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), pin: pinValue }),
      })
      const data = await res.json()
      if (!res.ok) {
        showToast({ title: "Login failed", description: data.error || "Check your credentials.", variant: "destructive" })
        setPin("")
        setLoading(false)
        return
      }

      const { user, token, mainStoreId, branches: availableBranches } = data

      if (availableBranches && availableBranches.length > 1) {
        setPendingUser(user)
        setPendingToken(token)
        setPendingMainId(mainStoreId)
        setBranches(availableBranches)
        setStep("branch")
        setLoading(false)
        return
      }

      const storeId = data.activeStoreId || user.externalId
      await finalizeLogin(user, token, storeId, mainStoreId || storeId)
    } catch (err: any) {
      showToast({ title: "Login failed", description: err.message, variant: "destructive" })
      setPin("")
      setLoading(false)
    }
  }

  // ── Owner login ─────────────────────────────────────────────────────────────
  const handleOwnerSubmit = async (pinValue: string) => {
    if (!identifier.trim() || pinValue.length !== PIN_LENGTH) return
    setLoading(true)
    try {
      const res = await fetch("/api/auth/owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: identifier.trim(), pin: pinValue }),
      })
      const data = await res.json()
      if (!res.ok) {
        showToast({ title: "Login failed", description: data.error || "Check your credentials.", variant: "destructive" })
        setPin("")
        setLoading(false)
        return
      }
      const { user, token } = data
      const storeId = user.externalId
      await finalizeLogin(user, token, storeId, storeId)
    } catch (err: any) {
      showToast({ title: "Login failed", description: err.message, variant: "destructive" })
      setPin("")
      setLoading(false)
    }
  }

  // ── Numpad ──────────────────────────────────────────────────────────────────
  const pressKey = (key: string) => {
    if (loading) return
    setActiveKey(key)
    setTimeout(() => setActiveKey(null), 120)
    if (key === "⌫") {
      setPin(v => v.slice(0, -1))
    } else if (pin.length < PIN_LENGTH) {
      const next = pin + key
      setPin(next)
      if (next.length === PIN_LENGTH) {
        setTimeout(() => loginMode === "staff" ? handleStaffSubmit(next) : handleOwnerSubmit(next), 150)
      }
    }
  }

  const numpadKeys = ["1","2","3","4","5","6","7","8","9","","0","⌫"]
  const isIdentifierReady = identifier.trim().length >= 4
  const isUsernameReady   = username.trim().length >= 2

  // ── Step labels ─────────────────────────────────────────────────────────────
  const stepCount = loginMode === "staff" ? 3 : 2 // staff has branch step potentially
  const currentStep = step === "identifier" ? 1 : step === "pin" ? 2 : step === "branch" ? 3 : 1

  const headingText = () => {
    if (step === "forgot")  return "Reset PIN"
    if (step === "pin")     return "Enter your PIN"
    if (step === "branch")  return "Select Branch"
    if (loginMode === "staff") return "Staff Login"
    return "Kumusta! 👋"
  }

  const subText = () => {
    if (step === "forgot")  return "We'll email you a new PIN"
    if (step === "pin")     return loginMode === "staff" ? `@${username}` : identifier
    if (step === "branch")  return `Welcome, ${pendingUser?.name || username}! Choose your branch`
    if (loginMode === "staff") return "Sign in with your username"
    return "Sign in to your store"
  }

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
            onClick={() => resetMode("owner")}
          >
            Owner
          </button>
          <button
            type="button"
            className={`flex-1 h-10 rounded-xl text-[13px] font-bold transition-all ${
              loginMode === "staff" ? "bg-amber-900 text-amber-50 shadow" : "text-amber-900/60"
            }`}
            onClick={() => resetMode("staff")}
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
          <h1 className="text-[28px] font-black text-amber-950 leading-tight tracking-tight">{headingText()}</h1>
          <p className="text-[14px] text-amber-900/60 mt-1">{subText()}</p>
        </div>

        {/* Step indicator */}
        {step !== "forgot" && (
          <div className="flex items-center gap-2 mb-8">
            <div className={`h-1.5 rounded-full flex-1 transition-all ${step === "identifier" ? "bg-amber-900" : "bg-amber-900/30"}`} />
            <div className={`h-1.5 rounded-full flex-1 transition-all ${step === "pin" ? "bg-amber-900" : "bg-amber-900/20"}`} />
            {loginMode === "staff" && (
              <div className={`h-1.5 rounded-full flex-1 transition-all ${step === "branch" ? "bg-amber-900" : "bg-amber-900/15"}`} />
            )}
          </div>
        )}

        {/* ── Step: Identifier ── */}
        {step === "identifier" && (
          <div className="mb-8">
            <p className="text-[11px] font-bold text-amber-900/50 uppercase tracking-widest mb-3">
              {loginMode === "staff" ? "Username" : "Store ID or Email"}
            </p>
            <input
              type="text"
              autoFocus
              value={loginMode === "staff" ? username : identifier}
              onChange={e => loginMode === "staff"
                ? setUsername(e.target.value.toLowerCase().replace(/\s/g, ""))
                : setIdentifier(e.target.value)
              }
              onKeyDown={e => {
                if (e.key === "Enter") {
                  if (loginMode === "staff" && isUsernameReady) setStep("pin")
                  if (loginMode === "owner" && isIdentifierReady) setStep("pin")
                }
              }}
              placeholder={loginMode === "staff" ? "e.g. maria" : "123456 or your@email.com"}
              className="w-full h-14 rounded-2xl bg-white/60 border border-amber-900/20 px-4 text-[16px] font-semibold text-amber-950 placeholder:text-amber-900/30 focus:outline-none focus:border-amber-900/50 focus:bg-white/80"
            />
            {loginMode === "staff" && (
              <p className="text-[12px] text-amber-900/50 mt-2">Enter the username set by your store owner</p>
            )}
          </div>
        )}

        {/* ── Step: PIN ── */}
        {step === "pin" && (
          <div className="mb-8">
            <p className="text-[11px] font-bold text-amber-900/50 uppercase tracking-widest mb-3">{PIN_LENGTH}-Digit PIN</p>
            <div className="flex items-center justify-center gap-5">
              {Array.from({ length: PIN_LENGTH }).map((_, i) => (
                <div
                  key={i}
                  className={`rounded-full transition-all duration-150 ${
                    i < pin.length
                      ? "h-5 w-5 bg-amber-900 shadow-md"
                      : i === pin.length
                      ? "h-4 w-4 bg-amber-900/20 border-2 border-amber-900/50"
                      : "h-3.5 w-3.5 bg-amber-900/15"
                  }`}
                />
              ))}
            </div>
          </div>
        )}

        {/* ── Step: Branch picker ── */}
        {step === "branch" && (
          <div className="mb-6 space-y-3">
            {branches.map(branch => (
              <button
                key={branch.id}
                type="button"
                disabled={loading}
                onClick={() => handleBranchSelect(branch)}
                className="w-full flex items-center justify-between p-4 rounded-2xl bg-white/70 border border-amber-900/15 hover:bg-white/90 active:scale-[0.98] transition-all text-left"
                style={{ WebkitTapHighlightColor: "transparent" }}
              >
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-amber-900/10 flex items-center justify-center">
                    <Building2 className="h-5 w-5 text-amber-900/60" />
                  </div>
                  <div>
                    <p className="font-bold text-amber-950 text-[15px]">{branch.branchName}</p>
                    {branch.address && (
                      <p className="text-[12px] text-amber-900/50 mt-0.5">{branch.address}</p>
                    )}
                    <p className="text-[11px] text-amber-900/40 mt-0.5">ID: {branch.branchExternalId}</p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-amber-900/30 shrink-0" />
              </button>
            ))}
          </div>
        )}

        {/* ── Step: Forgot PIN ── */}
        {step === "forgot" && (
          <div className="mb-6 space-y-4">
            {resetSent ? (
              <div className="rounded-2xl bg-green-50 border border-green-200 p-5 text-center space-y-2">
                <p className="text-2xl">📧</p>
                <p className="font-bold text-green-800">Check your email!</p>
                <p className="text-[13px] text-green-700">
                  A new temporary PIN has been sent to <strong>{resetEmail}</strong>. Use it to log in, then change your PIN in User Management.
                </p>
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
                <p className="text-[13px] text-amber-900/60">
                  Enter the email address registered to your store. We'll send you a new temporary PIN.
                </p>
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

        {/* ── Numpad (PIN step only) ── */}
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
                  onPointerDown={() => { if (!loading) pressKey(key) }}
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

        {/* ── Action buttons ── */}
        {step === "identifier" && (
          <Button
            size="lg"
            className="w-full h-14 text-[16px] font-bold rounded-2xl shadow-md bg-amber-900 hover:bg-amber-800 text-amber-50 border-0"
            disabled={(loginMode === "staff" ? !isUsernameReady : !isIdentifierReady) || loading}
            onClick={() => setStep("pin")}
          >
            Next →
          </Button>
        )}

        {step === "pin" && (
          <Button
            size="lg"
            className="w-full h-14 text-[16px] font-bold rounded-2xl shadow-md bg-amber-900 hover:bg-amber-800 text-amber-50 border-0"
            disabled={pin.length !== PIN_LENGTH || loading}
            onClick={() => loginMode === "staff" ? handleStaffSubmit(pin) : handleOwnerSubmit(pin)}
          >
            {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Signing in…</> : "Sign in"}
          </Button>
        )}

        {step === "forgot" && !resetSent && (
          <Button
            size="lg"
            className="w-full h-14 text-[16px] font-bold rounded-2xl shadow-md bg-amber-900 hover:bg-amber-800 text-amber-50 border-0"
            disabled={!resetEmail.trim() || loading}
            onClick={handleForgotPin}
          >
            {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Sending…</> : "Send Reset PIN 📧"}
          </Button>
        )}

        {/* ── Footer ── */}
        <div className="mt-4 flex items-center justify-between">
          {(step === "pin" || step === "forgot" || step === "branch") ? (
            <button
              type="button"
              className="text-[13px] text-amber-900/50 font-medium"
              onClick={() => {
                if (step === "branch") { setStep("pin"); setPin(""); setBranches([]) }
                else { setStep("identifier"); setPin("") }
              }}
            >
              ← Back
            </button>
          ) : (
            <Link href="/register" className="text-[13px] text-amber-900/60 font-semibold underline underline-offset-2">
              New store? Register
            </Link>
          )}
          {step !== "forgot" && step !== "branch" && loginMode === "owner" && (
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
