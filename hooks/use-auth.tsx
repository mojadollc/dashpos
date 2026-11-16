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
const VERIFY_INTERVAL_MS = 10 * 60 * 1000  // 10 minutes
const VERIFY_COOLDOWN_MS = 5 * 60 * 1000   // skip re-check if last check < 5 min ago
const VERIFY_RETRY_DELAY_MS = 30 * 1000    // wait 30s before retrying after network error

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
        if (!r.ok) throw new Error("server_error")  // 5xx / network — stay logged in
        return r.json()
      })
      .then(({ valid, user: freshUser }) => {
        if (valid && freshUser) {
          setUser(freshUser)
          lastCheckedAtRef.current = Date.now()
        } else if (valid === false) {
          // Server explicitly says invalid — only then wipe token
          localStorage.removeItem(SESSION_TOKEN_KEY)
          tokenRef.current = null
        }
        // valid === undefined (malformed response) — stay logged in
      })
      .catch(() => {
        // Network error or server error on startup — keep user logged in
        // Background polling will re-verify when connectivity is restored
        lastErrorAtRef.current = Date.now()
      })
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback((u: StoreUser, token: string) => {
    setUser(u)
    tokenRef.current = token
    // Token in localStorage — survives app backgrounding on mobile
    localStorage.setItem(SESSION_TOKEN_KEY, token)
  }, [])

  const logout = useCallback(() => {
    setUser(null)
    tokenRef.current = null
    localStorage.removeItem(SESSION_TOKEN_KEY)
    // Also clear legacy keys
    localStorage.removeItem("pos_current_user")
  }, [])

  // Background polling — re-validates token against DB every 10 min
  // Runs whenever user is set OR when we have a token but user failed to load (network error on startup)
  useEffect(() => {
    if (loading) return
    // Run if logged in, OR if we have a token but user didn't load (startup network error)
    const hasToken = !!tokenRef.current
    if (!user?.id && !hasToken) return

    let cancelled = false

    const check = async (force = false) => {
      const now = Date.now()
      if (!force && now - lastCheckedAtRef.current < VERIFY_COOLDOWN_MS) return
      // If we recently had a network error, back off — don't hammer the server
      if (now - lastErrorAtRef.current < VERIFY_RETRY_DELAY_MS) return
      if (!tokenRef.current) return  // no token = already logged out, don't redirect
      try {
        const res = await fetch(`/api/auth/verify?token=${tokenRef.current}`, { cache: "no-store" })
        if (cancelled) return
        if (!res.ok) {
          // Server error (5xx) or network hiccup — do NOT logout, just back off
          lastErrorAtRef.current = Date.now()
          return
        }
        const { valid, user: freshUser } = await res.json()
        if (cancelled) return
        lastCheckedAtRef.current = Date.now()
        if (!valid) {
          // Server explicitly says token is invalid — only then logout
          logout()
          router.replace("/login")
        } else if (freshUser) {
          setUser(freshUser)
        }
      } catch {
        // Network error (offline, timeout) — stay logged in, back off
        lastErrorAtRef.current = Date.now()
      }
    }

    const interval = setInterval(() => check(true), VERIFY_INTERVAL_MS)
    const onVisible = () => { if (document.visibilityState === "visible") check() }
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      cancelled = true
      clearInterval(interval)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [loading, user?.id, tokenRef.current, logout, router])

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
