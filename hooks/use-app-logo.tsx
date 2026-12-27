"use client"

import { useState, useEffect } from "react"

const CACHE_KEY = "app_logo_url"
const CACHE_TTL = 10 * 60 * 1000 // 10 minutes

export function useAppLogo(): string {
  const [logoUrl, setLogoUrl] = useState<string>(() => {
    if (typeof window === "undefined") return "/admin-logo.webp"
    try {
      const raw = localStorage.getItem(CACHE_KEY)
      if (raw) {
        const { url, at } = JSON.parse(raw)
        if (url && Date.now() - at < CACHE_TTL) return url
      }
    } catch {}
    return "/admin-logo.webp"
  })

  useEffect(() => {
    fetch("/api/management/api-keys")
      .then(r => r.json())
      .then(d => {
        const url = d.data?.app_logo_url
        if (url) {
          setLogoUrl(url)
          try { localStorage.setItem(CACHE_KEY, JSON.stringify({ url, at: Date.now() })) } catch {}
        }
      })
      .catch(() => {})
  }, [])

  return logoUrl
}
