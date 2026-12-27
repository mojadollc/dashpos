"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { Menu, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAppLogo } from "@/hooks/use-app-logo"

export function HomeNavbar() {
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const logoUrl = useAppLogo()

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20)
    window.addEventListener("scroll", onScroll)
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  const links = [
    { label: "Features", href: "#features" },
    { label: "Pricing", href: "#pricing" },
    { label: "Business Types", href: "#business-types" },
    { label: "FAQ", href: "#faq" },
  ]

  return (
    <header className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
      scrolled
        ? "bg-[#0a0a0a]/90 backdrop-blur-xl border-b border-white/5 shadow-[0_1px_0_rgba(255,255,255,0.05)]"
        : "bg-transparent"
    }`}>
      <div className="container mx-auto px-6 max-w-7xl">
        <div className="flex h-18 py-4 items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="relative">
              <div className="absolute inset-0 bg-amber-400/20 rounded-xl blur-md group-hover:bg-amber-400/30 transition-all" />
              <img src={logoUrl} alt="Payroo POS" className="relative h-9 w-9 rounded-xl object-contain" />
            </div>
            <div className="leading-tight">
              <span className="font-black text-[17px] text-white tracking-tight">Payroo POS</span>
              <span className="block text-[10px] text-white/30 leading-none font-medium tracking-widest uppercase">by MOJADOO</span>
            </div>
          </Link>

          {/* Desktop links */}
          <nav className="hidden md:flex items-center gap-1">
            {links.map(l => (
              <a key={l.href} href={l.href}
                className="px-4 py-2 text-sm font-medium text-white/50 hover:text-white transition-colors rounded-lg hover:bg-white/5">
                {l.label}
              </a>
            ))}
          </nav>

          {/* Desktop CTA */}
          <div className="hidden md:flex items-center gap-2">
            <Link href="/affiliate">
              <Button variant="ghost" size="sm" className="text-white/50 hover:text-white hover:bg-white/5 text-sm">
                🎁 Earn ₱150
              </Button>
            </Link>
            <Link href="/login">
              <Button variant="ghost" size="sm" className="text-white/50 hover:text-white hover:bg-white/5 text-sm">
                Login
              </Button>
            </Link>
            <Link href="#pricing">
              <Button size="sm" className="bg-amber-400 hover:bg-amber-300 text-black font-bold text-sm px-5 rounded-lg shadow-[0_0_20px_rgba(251,191,36,0.3)]">
                Get Started
              </Button>
            </Link>
          </div>

          {/* Mobile toggle */}
          <button
            className="md:hidden p-2 rounded-lg text-white/60 hover:text-white hover:bg-white/5 transition-colors"
            onClick={() => setMobileOpen(v => !v)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="md:hidden bg-[#0a0a0a]/95 backdrop-blur-xl border-b border-white/5 px-6 pb-6 space-y-1">
          {links.map(l => (
            <a key={l.href} href={l.href} onClick={() => setMobileOpen(false)}
              className="block px-3 py-2.5 text-sm font-medium text-white/50 hover:text-white rounded-lg hover:bg-white/5 transition-colors">
              {l.label}
            </a>
          ))}
          <div className="pt-3 flex flex-col gap-2 border-t border-white/5 mt-3">
            <Link href="/affiliate" onClick={() => setMobileOpen(false)}>
              <Button variant="outline" className="w-full border-white/10 text-white/70 hover:bg-white/5">🎁 Earn ₱150 — Affiliate</Button>
            </Link>
            <Link href="/login" onClick={() => setMobileOpen(false)}>
              <Button variant="outline" className="w-full border-white/10 text-white/70 hover:bg-white/5">Login</Button>
            </Link>
            <Link href="#pricing" onClick={() => setMobileOpen(false)}>
              <Button className="w-full bg-amber-400 hover:bg-amber-300 text-black font-bold">Get Started</Button>
            </Link>
          </div>
        </div>
      )}
    </header>
  )
}
