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

const AUTH_KEY = "pos_current_user"
const SESSION_TOKEN_KEY = "pos_session_token"
const VERIFY_INTERVAL_MS = 10 * 60 * 1000  // 10 minutes
const VERIFY_COOLDOWN_MS = 5 * 60 * 1000   // skip re-check if last check < 5 min ago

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
  const [user, setUser] = useState<StoreUser | null>(null)
  const [loading, setLoading] = useState(true)
  // Token is stored in sessionStorage — survives page reloads but is cleared
  // when the browser tab/window closes. Never stored in localStorage.
  const sessionToken = useRef<string | null>(null)

  useEffect(() => {
    try {
      const stored = localStorage.getItem(AUTH_KEY)
      if (stored) setUser(JSON.parse(stored))
      // Restore token from localStorage so it survives app backgrounding on mobile
      const storedToken = localStorage.getItem(SESSION_TOKEN_KEY)
      if (storedToken) sessionToken.current = storedToken
    } catch {}
    setLoading(false)
  }, [])

  const login = useCallback((u: StoreUser, token: string) => {
    setUser(u)
    localStorage.setItem(AUTH_KEY, JSON.stringify(u))
    sessionToken.current = token
    // Use localStorage (not sessionStorage) so token survives app backgrounding on mobile
    localStorage.setItem(SESSION_TOKEN_KEY, token)
  }, [])

  const logout = useCallback(() => {
    setUser(null)
    sessionToken.current = null
    localStorage.removeItem(AUTH_KEY)
    localStorage.removeItem(SESSION_TOKEN_KEY)
  }, [])

  // Poll /api/auth/verify every 5 min and on visibilitychange.
  // Validates the DB session token — if the token was deleted (PIN reset)
  // or the account deactivated, the user is immediately kicked out.
  useEffect(() => {
    if (loading || !user?.id) return

    let cancelled = false
    let lastCheckedAt = 0

    const check = async (force = false) => {
      if (!force && Date.now() - lastCheckedAt < VERIFY_COOLDOWN_MS) return
      // No token means the tab was closed and reopened — force re-login
      if (!sessionToken.current) {
        logout()
        router.replace("/login")
        return
      }
      try {
        const res = await fetch(`/api/auth/verify?token=${sessionToken.current}`, { cache: "no-store" })
        if (!res.ok || cancelled) return
        const { valid } = await res.json()
        if (cancelled) return
        lastCheckedAt = Date.now()
        if (!valid) {
          logout()
          router.replace("/login")
        }
      } catch { /* network error — stay logged in */ }
    }

    const initial = setTimeout(() => check(true), 30_000) // wait 30s before first check — avoids false logout on slow networks
    const interval = setInterval(() => check(true), VERIFY_INTERVAL_MS)
    const onVisible = () => { if (document.visibilityState === "visible") check() }
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      cancelled = true
      clearTimeout(initial)
      clearInterval(interval)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [loading, user?.id, logout, router])

  const isOwner = user?.role === "owner"
  const isSubAdmin = user?.role === "subadmin"
  const isCashier = user?.role === "cashier"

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
