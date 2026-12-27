"use client"

import { useState, useEffect, useCallback, useRef, createContext, useContext, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import type { StoreUser, UserRole, SubscriptionFeatures, SubadminPermissions } from "@/lib/firebase/types"

interface AuthState {
  user: StoreUser | null
  loading: boolean
  login: (user: StoreUser, token: string) => void
  logout: () => void
  isOwner: boolean
  isSubAdmin: boolean
  isCashier: boolean
  can: (role: UserRole) => boolean
  hasFeature: (feature: keyof SubscriptionFeatures) => boolean
  hasPermission: (perm: keyof SubadminPermissions) => boolean
}

const SESSION_TOKEN_KEY = "pos_session_token"
const VERIFY_INTERVAL_MS  = 60 * 60 * 1000  // 60 minutes — POS machines stay on all day
const VERIFY_COOLDOWN_MS  = 45 * 60 * 1000  // skip re-check if last check < 45 min ago
const VERIFY_RETRY_DELAY_MS = 10 * 60 * 1000 // wait 10 min before retrying after network error
const STARTUP_GRACE_MS    = 5 * 60 * 1000   // never logout within 5 min of app start (handles cold boot)

const AuthContext = createContext<AuthState>({
  user: null, loading: true,
  login: () => {}, logout: () => {},
  isOwner: false, isSubAdmin: false, isCashier: false,
  can: () => false,
  hasFeature: () => false,
  hasPermission: () => false,
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [user, setUser]       = useState<StoreUser | null>(null)
  const [loading, setLoading] = useState(true)
  const tokenRef              = useRef<string | null>(null)
  const lastCheckedAtRef       = useRef<number>(0)
  const lastErrorAtRef         = useRef<number>(0)

  const startupTimeRef = useRef<number>(Date.now())

  // On mount: restore token from localStorage and immediately verify against DB
  useEffect(() => {
    const token = localStorage.getItem(SESSION_TOKEN_KEY)
    if (!token) {
      setLoading(false)
      return
    }
    tokenRef.current = token
    // Fetch fresh user from DB — never trust stale localStorage user data
    fetch(`/api/auth/verify?token=${token}`, { cache: "no-store" })
      .then(r => {
        // 5xx or 503 (DB error) — stay logged in, treat as network error
        if (r.status >= 500) throw new Error("server_error")
        if (!r.ok) throw new Error("server_error")
        return r.json()
      })
      .then(({ valid, user: freshUser, error }) => {
        if (error === "server_error") { lastErrorAtRef.current = Date.now(); return }
        if (valid && freshUser) {
          setUser(freshUser)
          lastCheckedAtRef.current = Date.now()
        } else if (valid === false) {
          // Session genuinely invalid — wipe and redirect
          localStorage.removeItem(SESSION_TOKEN_KEY)
          tokenRef.current = null
          router.replace("/login")
        }
      })
      .catch(() => {
        // Network error or server error on startup — keep user logged in
        lastErrorAtRef.current = Date.now()
      })
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback((u: StoreUser, token: string) => {
    setUser(u)
    tokenRef.current = token
    // Token in localStorage — survives app backgrounding on mobile
    localStorage.setItem(SESSION_TOKEN_KEY, token)
    // Store user id for shift logout (only id — no sensitive data)
    if (u.id) localStorage.setItem("pos_current_user", JSON.stringify({ id: u.id, name: u.name }))
  }, [])

  const logout = useCallback(() => {
    const token = tokenRef.current
    const storedUser = localStorage.getItem("pos_current_user")
    if (token) {
      // Invalidate server-side session so the token can't be reused
      fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      }).catch(() => {})
      // Close open cashier shift
      try {
        const u = storedUser ? JSON.parse(storedUser) : null
        if (u?.id) {
          fetch("/api/cashier-shifts", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: u.id }),
          }).catch(() => {})
        }
      } catch { /* ignore */ }
    }
    setUser(null)
    tokenRef.current = null
    localStorage.removeItem(SESSION_TOKEN_KEY)
    localStorage.removeItem("pos_current_user")
  }, [])

  // Background polling — re-validates token against DB every 60 min
  useEffect(() => {
    if (loading) return
    const hasToken = !!tokenRef.current
    if (!user?.id && !hasToken) return

    let cancelled = false

    const check = async (force = false) => {
      const now = Date.now()
      if (now - startupTimeRef.current < STARTUP_GRACE_MS) return
      if (!force && now - lastCheckedAtRef.current < VERIFY_COOLDOWN_MS) return
      if (now - lastErrorAtRef.current < VERIFY_RETRY_DELAY_MS) return
      if (!tokenRef.current) return
      try {
        const res = await fetch(`/api/auth/verify?token=${tokenRef.current}`, { cache: "no-store" })
        if (cancelled) return
        if (res.status >= 500) { lastErrorAtRef.current = Date.now(); return }
        if (!res.ok) { lastErrorAtRef.current = Date.now(); return }
        const { valid, user: freshUser, error } = await res.json()
        if (cancelled) return
        if (error) { lastErrorAtRef.current = Date.now(); return }
        lastCheckedAtRef.current = Date.now()
        if (valid === false) {
          // Single authoritative check — no double-check race condition
          logout()
          router.replace("/login")
        } else if (freshUser) {
          setUser(freshUser)
        }
      } catch {
        lastErrorAtRef.current = Date.now()
      }
    }

    const interval = setInterval(() => check(true), VERIFY_INTERVAL_MS)
    const onVisible = () => { if (document.visibilityState === "visible") check(false) }
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      cancelled = true
      clearInterval(interval)
      document.removeEventListener("visibilitychange", onVisible)
    }
  // tokenRef.current intentionally excluded — refs don't trigger re-renders
  }, [loading, user?.id, logout, router])

  const isOwner    = user?.role === "owner"
  const isSubAdmin = user?.role === "subadmin"
  const isCashier  = user?.role === "cashier"

  const can = useCallback((minRole: UserRole): boolean => {
    if (!user) return false
    const hierarchy: UserRole[] = ["cashier", "subadmin", "owner"]
    return hierarchy.indexOf(user.role) >= hierarchy.indexOf(minRole)
  }, [user])

  const hasFeature = useCallback((feature: keyof SubscriptionFeatures): boolean => {
    if (!user) return false
    if (user.role === "owner") return true
    if (user.role === "cashier") return feature === "pos" || feature === "reports"
    if (feature === "pos") return true
    return user.allowedFeatures?.[feature] === true
  }, [user])

  const hasPermission = useCallback((perm: keyof SubadminPermissions): boolean => {
    if (!user) return false
    if (user.role === "owner") return true
    if (user.role === "subadmin") return user.permissions?.[perm] === true
    return false
  }, [user])

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, isOwner, isSubAdmin, isCashier, can, hasFeature, hasPermission }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
