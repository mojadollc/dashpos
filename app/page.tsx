"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { HomeNavbar } from "@/components/home-navbar"
import { Button } from "@/components/ui/button"
import {
  Store, Package, TrendingUp, Smartphone, Users, Zap,
  Heart, Check, ArrowRight, Wifi, Lock, Brain, Globe,
  Loader2, Gift, Sparkles, Rocket, Shield, ChevronRight,
  CreditCard, BarChart3, Truck, Star, Clock
} from "lucide-react"
import { useAuth } from "@/hooks/use-auth"
import { useAppLogo } from "@/hooks/use-app-logo"
import { PWAInstallPrompt } from "@/components/pwa-install-prompt"
import type { SubscriptionPlan } from "@/lib/firebase/types"

export default function HomePage() {
  const router = useRouter()
  const { user, loading } = useAuth()
  const logoUrl = useAppLogo()
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [plansLoading, setPlansLoading] = useState(true)

  useEffect(() => {
    if (!loading && user) router.push("/pos")
  }, [user, loading, router])

  useEffect(() => {
    fetch("/api/management/plans")
      .then(async r => { try { return await r.json() } catch { return { data: [] } } })
      .then(({ data: p }) => setPlans((p ?? []).filter((pl: any) => pl.isActive)))
      .catch(() => {})
      .finally(() => setPlansLoading(false))
  }, [])

  if (loading || user) return null

  const featureLabels: Record<string, string> = {
    pos: "Point of Sale",
    inventory: "Inventory Management",
    ewallet: "GCash & Maya Payments",
    reports: "Sales Reports & Analytics",
    loyalty: "Customer Loyalty Program",
    utang: "Credit (Utang) Tracking",
    aiRestock: "AI Restock Suggestions",
    multiUser: "Multi-User & Staff Roles",
    exportData: "Export Data (CSV/PDF)",
    marketIntelligence: "Market Intelligence",
    delivery: "Online Delivery Orders",
  }

  return (
    <div className="min-h-screen bg-[#080808] text-white overflow-x-hidden">
      <PWAInstallPrompt />
      <HomeNavbar />

      {/* ── HERO ─────────────────────────────────────────────────────────── */}
      <section className="relative min-h-screen flex items-center pt-20 pb-24 px-6 overflow-hidden">
        {/* Background */}
        <div className="absolute inset-0 -z-10">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(251,191,36,0.12),transparent)]" />
          <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:72px_72px]" />
          <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[900px] h-[500px] bg-amber-500/5 rounded-full blur-[120px]" />
        </div>

        <div className="container mx-auto max-w-6xl w-full">
          <div className="text-center space-y-8 max-w-4xl mx-auto">

            {/* Pill badge */}
            <div className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full border border-amber-400/20 bg-amber-400/5 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
              <span className="text-sm font-medium text-amber-300/90">#1 POS System for Filipino Stores</span>
            </div>

            {/* Headline */}
            <h1 className="text-6xl sm:text-7xl md:text-8xl font-black tracking-tight leading-[0.9]">
              <span className="text-white">Run your store</span>
              <br />
              <span className="bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 bg-clip-text text-transparent">
                like a pro.
              </span>
            </h1>

            <p className="text-lg md:text-xl text-white/40 leading-relaxed max-w-2xl mx-auto">
              The all-in-one POS built for sari-sari stores, salons, carinderia & Filipino SMEs.
              No hardware needed — just your phone.
            </p>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
              <Link href="/subscription">
                <Button size="lg" className="gap-2 bg-amber-400 hover:bg-amber-300 text-black font-bold text-base px-8 h-13 rounded-xl shadow-[0_0_40px_rgba(251,191,36,0.25)] hover:shadow-[0_0_60px_rgba(251,191,36,0.4)] transition-all">
                  <Rocket className="h-4 w-4" /> Start Free Trial
                </Button>
              </Link>
              <Link href="/login">
                <Button size="lg" variant="outline" className="border-white/10 bg-white/5 hover:bg-white/10 text-white/80 hover:text-white text-base px-8 h-13 rounded-xl backdrop-blur-sm">
                  Login <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </Link>
            </div>

            {/* Trust row */}
            <div className="flex items-center justify-center gap-8 pt-4 flex-wrap">
              {[
                { icon: <Wifi className="h-3.5 w-3.5" />, text: "Works Offline" },
                { icon: <Shield className="h-3.5 w-3.5" />, text: "Secure & Private" },
                { icon: <Zap className="h-3.5 w-3.5" />, text: "5-Min Setup" },
                { icon: <Clock className="h-3.5 w-3.5" />, text: "24/7 Support" },
              ].map((item, i) => (
                <div key={i} className="flex items-center gap-2 text-white/30 text-sm">
                  {item.icon}
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Feature preview cards */}
          <div className="grid grid-cols-3 gap-4 mt-20 max-w-3xl mx-auto">
            {[
              { icon: <Store className="h-5 w-5" />, label: "Lightning POS", color: "amber" },
              { icon: <BarChart3 className="h-5 w-5" />, label: "Sales Analytics", color: "blue" },
              { icon: <CreditCard className="h-5 w-5" />, label: "GCash & Maya", color: "emerald" },
            ].map((c, i) => (
              <div key={i} className="group relative rounded-2xl border border-white/5 bg-white/[0.03] p-5 hover:border-white/10 hover:bg-white/[0.05] transition-all text-center">
                <div className="flex justify-center mb-3 text-white/40 group-hover:text-white/70 transition-colors">
                  {c.icon}
                </div>
                <p className="text-xs font-medium text-white/30 group-hover:text-white/60 transition-colors">{c.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── STATS ────────────────────────────────────────────────────────── */}
      <section className="py-20 px-6 border-y border-white/5">
        <div className="container mx-auto max-w-4xl">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {[
              { value: "105+", label: "Active Stores" },
              { value: "₱3M+", label: "Processed" },
              { value: "99.9%", label: "Uptime" },
              { value: "24/7", label: "Support" },
            ].map((stat, i) => (
              <div key={i} className="text-center">
                <div className="text-4xl md:text-5xl font-black text-white mb-2">{stat.value}</div>
                <div className="text-sm text-white/30 uppercase tracking-widest">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FEATURES ─────────────────────────────────────────────────────── */}
      <section className="py-28 px-6" id="features">
        <div className="container mx-auto max-w-6xl">
          <div className="text-center mb-16 space-y-4">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-amber-400/70">Features</p>
            <h2 className="text-4xl md:text-5xl font-black tracking-tight text-white">
              Everything your store needs
            </h2>
            <p className="text-white/40 max-w-xl mx-auto text-lg">
              From checkout to analytics — one platform to run your entire business.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              { icon: <Store className="h-5 w-5" />, title: "Lightning POS", desc: "Scan barcodes & process sales in seconds", accent: "amber" },
              { icon: <Package className="h-5 w-5" />, title: "Smart Inventory", desc: "Real-time stock tracking with low-stock alerts", accent: "blue" },
              { icon: <BarChart3 className="h-5 w-5" />, title: "Sales Analytics", desc: "Profit, trends & insights at a glance", accent: "emerald" },
              { icon: <Heart className="h-5 w-5" />, title: "Loyalty Program", desc: "Reward customers with points & QR cards", accent: "pink" },
              { icon: <Users className="h-5 w-5" />, title: "Multi-User", desc: "Staff roles, cashier PINs & shift tracking", accent: "violet" },
              { icon: <CreditCard className="h-5 w-5" />, title: "E-Wallet", desc: "GCash & Maya cash-in/cash-out", accent: "cyan" },
              { icon: <Brain className="h-5 w-5" />, title: "AI Restock", desc: "Smart predictions on what to order next", accent: "orange" },
              { icon: <Globe className="h-5 w-5" />, title: "Market Intel", desc: "See what's trending in your area", accent: "indigo" },
              { icon: <Truck className="h-5 w-5" />, title: "Delivery Orders", desc: "Accept online orders from customers", accent: "teal" },
            ].map((f, i) => (
              <div key={i} className="group flex items-start gap-4 p-5 rounded-2xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.05] hover:border-white/10 transition-all duration-300">
                <div className="h-9 w-9 rounded-xl bg-white/5 flex items-center justify-center text-white/50 group-hover:text-white/80 shrink-0 transition-colors">
                  {f.icon}
                </div>
                <div>
                  <h3 className="font-semibold text-white/80 group-hover:text-white mb-0.5 transition-colors">{f.title}</h3>
                  <p className="text-sm text-white/30 leading-relaxed">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ─────────────────────────────────────────────────── */}
      <section className="py-28 px-6 border-y border-white/5 relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_60%_50%_at_50%_50%,rgba(251,191,36,0.04),transparent)]" />
        <div className="container mx-auto max-w-4xl">
          <div className="text-center mb-16 space-y-4">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-amber-400/70">How It Works</p>
            <h2 className="text-4xl md:text-5xl font-black tracking-tight text-white">
              Up and running in minutes
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-8 relative">
            {/* Connector line */}
            <div className="hidden md:block absolute top-8 left-[calc(16.67%+1rem)] right-[calc(16.67%+1rem)] h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
            {[
              { step: "01", title: "Subscribe", desc: "Pick a plan and create your store account in under 2 minutes." },
              { step: "02", title: "Add Products", desc: "Scan barcodes or type them in. Import from CSV if you have many." },
              { step: "03", title: "Start Selling", desc: "Open the POS, scan items, accept payments. That's it." },
            ].map((s, i) => (
              <div key={i} className="text-center space-y-5 relative">
                <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl border border-amber-400/20 bg-amber-400/5 text-amber-400 font-black text-xl">
                  {s.step}
                </div>
                <h3 className="text-xl font-bold text-white">{s.title}</h3>
                <p className="text-white/35 leading-relaxed text-sm">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── PRICING ──────────────────────────────────────────────────────── */}
      <section className="py-28 px-6" id="pricing">
        <div className="container mx-auto max-w-5xl">
          <div className="text-center mb-16 space-y-4">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-amber-400/70">Pricing</p>
            <h2 className="text-4xl md:text-5xl font-black tracking-tight text-white">
              Simple, transparent pricing
            </h2>
            <p className="text-white/40 text-lg">No hidden fees. No contracts. Cancel anytime.</p>
          </div>

          {plansLoading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-amber-400/50" />
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-5 max-w-3xl mx-auto">
              {plans.map(plan => {
                const isGold = plan.tier === "gold"
                const enabledFeatures = Object.entries(plan.features).filter(([, v]) => v)
                const disabledFeatures = Object.entries(plan.features).filter(([, v]) => !v)
                return (
                  <div key={plan.id} className={`relative rounded-3xl overflow-hidden ${
                    isGold
                      ? "border border-amber-400/20 bg-gradient-to-b from-amber-400/5 to-transparent"
                      : "border border-white/5 bg-white/[0.02]"
                  }`}>
                    {isGold && (
                      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-amber-400/60 to-transparent" />
                    )}
                    <div className="p-8">
                      <div className="flex items-start justify-between mb-6">
                        <div>
                          <h3 className="text-xl font-bold text-white">{plan.name}</h3>
                          <p className="text-sm text-white/30 mt-1">{plan.description}</p>
                        </div>
                        {isGold && (
                          <span className="text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-amber-400/10 text-amber-400 border border-amber-400/20">
                            Popular
                          </span>
                        )}
                      </div>

                      <div className="mb-8">
                        {plan.price === 0 ? (
                          <div className="flex items-baseline gap-2">
                            <span className="text-5xl font-black text-white">Free</span>
                            <span className="text-white/30 text-sm">forever</span>
                          </div>
                        ) : (
                          <div className="flex items-baseline gap-1">
                            <span className="text-white/40 text-lg">₱</span>
                            <span className="text-5xl font-black text-white">{plan.price.toLocaleString()}</span>
                            <span className="text-white/30 text-sm">/month</span>
                          </div>
                        )}
                      </div>

                      <Link href="/subscription">
                        <Button className={`w-full h-12 rounded-xl font-semibold text-sm mb-8 ${
                          isGold
                            ? "bg-amber-400 hover:bg-amber-300 text-black shadow-[0_0_30px_rgba(251,191,36,0.2)]"
                            : "bg-white/5 hover:bg-white/10 text-white border border-white/10"
                        }`}>
                          {plan.price === 0 ? "Get Started Free" : "Subscribe Now"}
                          <ArrowRight className="h-4 w-4 ml-2" />
                        </Button>
                      </Link>

                      <div className="space-y-3 pt-6 border-t border-white/5">
                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/20 mb-4">
                          What&apos;s included
                        </p>
                        {enabledFeatures.map(([k]) => (
                          <div key={k} className="flex items-center gap-3">
                            <div className="h-4 w-4 rounded-full bg-amber-400/10 flex items-center justify-center shrink-0">
                              <Check className="h-2.5 w-2.5 text-amber-400" />
                            </div>
                            <span className="text-sm text-white/50">{featureLabels[k] || k}</span>
                          </div>
                        ))}
                        {disabledFeatures.map(([k]) => (
                          <div key={k} className="flex items-center gap-3 opacity-25">
                            <div className="h-4 w-4 rounded-full bg-white/5 flex items-center justify-center shrink-0">
                              <span className="text-[8px] text-white/40">✕</span>
                            </div>
                            <span className="text-sm text-white/30 line-through">{featureLabels[k] || k}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <div className="flex items-center justify-center gap-8 mt-12 text-sm text-white/20 flex-wrap">
            {[
              { icon: <Lock className="h-3.5 w-3.5" />, text: "Secure payment" },
              { icon: <Zap className="h-3.5 w-3.5" />, text: "Instant activation" },
              { icon: <Shield className="h-3.5 w-3.5" />, text: "Cancel anytime" },
            ].map((t, i) => (
              <div key={i} className="flex items-center gap-2">{t.icon}<span>{t.text}</span></div>
            ))}
          </div>
        </div>
      </section>

      {/* ── BUSINESS TYPES ───────────────────────────────────────────────── */}
      <section className="py-28 px-6 border-y border-white/5" id="business-types">
        <div className="container mx-auto max-w-5xl">
          <div className="text-center mb-16 space-y-4">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-amber-400/70">Business Types</p>
            <h2 className="text-4xl md:text-5xl font-black tracking-tight text-white">Built for every Filipino store</h2>
            <p className="text-white/40 max-w-xl mx-auto">Whether you run a sari-sari store, pharmacy, or online shop — Payroo adapts to your business.</p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {[
              { emoji: "🏪", name: "Sari-Sari Store", desc: "Retail & general merchandise" },
              { emoji: "💊", name: "Pharmacy", desc: "Drugstore & health products" },
              { emoji: "🔧", name: "Hardware", desc: "Construction & tools" },
              { emoji: "🍜", name: "Carinderia", desc: "Food stall & eatery" },
              { emoji: "💇", name: "Salon", desc: "Barbershop & beauty" },
              { emoji: "🧺", name: "Laundry", desc: "Laundry & dry cleaning" },
              { emoji: "🏍️", name: "Motorshop", desc: "Auto parts & repair" },
              { emoji: "🖨️", name: "Printing", desc: "Tarpaulin & documents" },
              { emoji: "🛒", name: "Online Shop", desc: "E-commerce & delivery" },
              { emoji: "🥖", name: "Bakery", desc: "Bread & pastries" },
              { emoji: "📱", name: "Cellphone Shop", desc: "Gadgets & accessories" },
              { emoji: "🌾", name: "Agri Supply", desc: "Farm & garden supplies" },
            ].map(biz => (
              <div key={biz.name} className="group rounded-2xl border border-white/5 bg-white/[0.02] p-4 hover:border-white/10 hover:bg-white/[0.04] transition-all text-center">
                <div className="text-3xl mb-2">{biz.emoji}</div>
                <div className="font-semibold text-sm text-white/70 group-hover:text-white transition-colors">{biz.name}</div>
                <div className="text-xs text-white/25 mt-0.5">{biz.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAQ ──────────────────────────────────────────────────────────── */}
      <section className="py-28 px-6" id="faq">
        <div className="container mx-auto max-w-3xl">
          <div className="text-center mb-16 space-y-4">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-amber-400/70">FAQ</p>
            <h2 className="text-4xl md:text-5xl font-black tracking-tight text-white">Frequently Asked Questions</h2>
          </div>
          <div className="space-y-2">
            {[
              { q: "Is Payroo free to use?", a: "Yes! We offer a free Basic plan with core POS features. Upgrade to Gold or Enterprise for advanced features like AI restock, multi-user, and data export." },
              { q: "Do I need internet to use it?", a: "Payroo works offline for scanning and selling. Sales sync automatically when you're back online. Perfect for areas with unstable connection." },
              { q: "Can I use it on my phone?", a: "Absolutely! Payroo is a PWA (Progressive Web App) that works like a native app on Android and iOS. Install it from your browser — no Play Store needed." },
              { q: "Does it support barcode scanning?", a: "Yes — use your phone camera or a USB/Bluetooth barcode scanner. We support EAN-13, UPC, Code 128, and more." },
              { q: "How do I accept GCash/Maya payments?", a: "Enable E-Wallet in your dashboard. You can record cash-in, cash-out, and load transactions with automatic commission tracking." },
              { q: "Can multiple staff use it?", a: "Yes! Gold and Enterprise plans support multiple users with role-based access (Owner, Sub-Admin, Cashier) and shift time tracking." },
              { q: "Is my data safe?", a: "Your data is stored securely on PostgreSQL with encryption. Only you and your authorized staff can access it." },
            ].map((item, i) => (
              <details key={i} className="group rounded-2xl border border-white/5 bg-white/[0.02] overflow-hidden hover:border-white/10 transition-colors">
                <summary className="flex items-center justify-between p-5 cursor-pointer hover:bg-white/[0.02] transition-colors list-none">
                  <span className="font-semibold text-sm text-white/70 group-open:text-white pr-4 transition-colors">{item.q}</span>
                  <ChevronRight className="h-4 w-4 text-white/20 group-open:rotate-90 transition-transform flex-shrink-0" />
                </summary>
                <div className="px-5 pb-5 text-sm text-white/35 leading-relaxed border-t border-white/5 pt-4">{item.a}</div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── AFFILIATE ────────────────────────────────────────────────────── */}
      <section className="py-20 px-6 border-y border-white/5">
        <div className="container mx-auto max-w-4xl">
          <div className="relative rounded-3xl border border-emerald-500/15 bg-emerald-500/5 p-12 md:p-16 text-center overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_60%_at_50%_50%,rgba(16,185,129,0.06),transparent)] -z-10" />
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 mb-6">
              <Gift className="h-3.5 w-3.5 text-emerald-400" />
              <span className="text-sm font-semibold text-emerald-400">Affiliate Program</span>
            </div>
            <h2 className="text-4xl md:text-5xl font-black text-white mb-4">Earn ₱150 per referral</h2>
            <p className="text-white/40 max-w-xl mx-auto mb-8 text-lg">
              Share Payroo with store owners. Get ₱150 for every subscription. Unlimited earnings, withdraw via GCash.
            </p>
            <Link href="/affiliate">
              <Button size="lg" className="bg-emerald-500 hover:bg-emerald-400 text-white font-bold px-8 h-13 rounded-xl shadow-[0_0_30px_rgba(16,185,129,0.2)]">
                <Gift className="h-4 w-4 mr-2" /> Join & Start Earning
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* ── FINAL CTA ────────────────────────────────────────────────────── */}
      <section className="py-32 px-6 relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_60%_60%_at_50%_50%,rgba(251,191,36,0.06),transparent)]" />
        <div className="container mx-auto max-w-3xl text-center space-y-8">
          <h2 className="text-5xl md:text-6xl font-black text-white leading-tight tracking-tight">
            Ready to modernize<br />your store?
          </h2>
          <p className="text-white/35 max-w-xl mx-auto text-lg">
            Join 105+ Filipino store owners already using Payroo POS to grow their business.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link href="/subscription">
              <Button size="lg" className="gap-2 bg-amber-400 hover:bg-amber-300 text-black font-bold text-base px-10 h-13 rounded-xl shadow-[0_0_40px_rgba(251,191,36,0.25)]">
                <Rocket className="h-4 w-4" /> Start Free Today
              </Button>
            </Link>
            <Link href="/login">
              <Button size="lg" variant="outline" className="border-white/10 bg-white/5 hover:bg-white/10 text-white/70 hover:text-white text-base px-10 h-13 rounded-xl">
                Login
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* ── FOOTER ───────────────────────────────────────────────────────── */}
      <footer className="border-t border-white/5 py-14 px-6">
        <div className="container mx-auto max-w-5xl">
          <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-10 mb-12">
            <div>
              <div className="flex items-center gap-2.5 mb-4">
                <img src={logoUrl} alt="Payroo" className="h-8 w-8 rounded-xl object-contain" />
                <span className="font-black text-base text-white">Payroo POS</span>
              </div>
              <p className="text-sm text-white/25 leading-relaxed">Built for Filipino SMEs.<br />by MOJADOO</p>
            </div>
            <div>
              <h4 className="font-semibold text-white/50 mb-4 text-xs uppercase tracking-widest">Product</h4>
              <ul className="space-y-2.5 text-sm text-white/25">
                <li><Link href="/subscription" className="hover:text-white/60 transition-colors">Pricing</Link></li>
                <li><Link href="/affiliate" className="hover:text-white/60 transition-colors">Affiliate</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-white/50 mb-4 text-xs uppercase tracking-widest">Support</h4>
              <ul className="space-y-2.5 text-sm text-white/25">
                <li><a href="mailto:support@payroo.xyz" className="hover:text-white/60 transition-colors">Email Support</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-white/50 mb-4 text-xs uppercase tracking-widest">Account</h4>
              <ul className="space-y-2.5 text-sm text-white/25">
                <li><Link href="/login" className="hover:text-white/60 transition-colors">Login</Link></li>
                <li><Link href="/subscription" className="hover:text-white/60 transition-colors">Register</Link></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-white/5 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-white/15">
            <p>© {new Date().getFullYear()} Payroo POS by MOJADOO. All rights reserved.</p>
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>All systems operational</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
