"use client"

import { useState, useEffect } from "react"
import {
  Eye, EyeOff, Save, RefreshCw, CheckCircle2, AlertCircle,
  ExternalLink, Key, Mail, Zap, CreditCard, Settings2, Wifi, Webhook,
  Smartphone, Copy, Check, ChevronDown, ChevronUp,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useToast } from "@/hooks/use-toast"

// ─── Types ────────────────────────────────────────────────────────────────────

interface KeyField {
  key: string
  label: string
  placeholder: string
  secret?: boolean
  hint?: string
  link?: string
}

interface Section {
  id: string
  title: string
  description: string
  icon: React.ElementType
  color: string
  badge?: string
  fields: KeyField[]
}

// ─── Config ───────────────────────────────────────────────────────────────────

const SECTIONS: Section[] = [
  {
    id: "paymongo",
    title: "PayMongo",
    description: "Send Funds, QRPh disbursements & E-Load wallet top-ups",
    icon: Zap,
    color: "text-rose-600 bg-rose-50",
    badge: "Recommended",
    fields: [
      {
        key: "paymongo_secret_key",
        label: "Secret Key",
        placeholder: "sk_live_...",
        secret: true,
        hint: "Live key required for Send Money. Never expose to client.",
        link: "https://dashboard.paymongo.com/developers",
      },
      {
        key: "paymongo_public_key",
        label: "Public Key",
        placeholder: "pk_live_...",
        hint: "Safe to use in frontend.",
        link: "https://dashboard.paymongo.com/developers",
      },
      {
        key: "paymongo_wallet_account",
        label: "Wallet Account Number",
        placeholder: "e.g. 09XXXXXXXXX",
        hint: "Source account number for outgoing transfers.",
      },
      {
        key: "paymongo_wallet_name",
        label: "Wallet Account Name",
        placeholder: "e.g. MOJADOO ECOMM ONLINE SHOP",
        hint: "Registered business name on PayMongo.",
      },
      {
        key: "paymongo_webhook_secret",
        label: "Webhook Secret",
        placeholder: "whsec_...",
        secret: true,
        hint: "Used to verify incoming PayMongo webhook events (e.g. E-Load top-up payments).",
        link: "https://dashboard.paymongo.com/developers",
      },
    ],
  },
  {
    id: "xendit",
    title: "Xendit",
    description: "Disbursements, invoice payments & webhook verification",
    icon: CreditCard,
    color: "text-blue-600 bg-blue-50",
    fields: [
      {
        key: "xendit_secret_key",
        label: "Secret Key",
        placeholder: "xnd_production_...",
        secret: true,
        hint: "Required for payouts and disbursements.",
        link: "https://dashboard.xendit.co/settings/developers",
      },
      {
        key: "xendit_webhook_token",
        label: "Webhook Token",
        placeholder: "your_webhook_token",
        secret: true,
        hint: "Used to verify incoming Xendit webhook events.",
      },
    ],
  },
  {
    id: "hitpay",
    title: "HitPay",
    description: "Alternative payout provider for store 8807",
    icon: CreditCard,
    color: "text-indigo-600 bg-indigo-50",
    fields: [
      {
        key: "hitpay_api_key",
        label: "API Key",
        placeholder: "your_hitpay_api_key",
        secret: true,
        hint: "Requires Transfers feature enabled on your HitPay account.",
        link: "https://dashboard.hit-pay.com/settings",
      },
      {
        key: "hitpay_api_url",
        label: "API URL",
        placeholder: "https://api.hit-pay.com/v1",
        hint: "Sandbox: https://api.sandbox.hit-pay.com/v1",
      },
    ],
  },
  {
    id: "gbits",
    title: "GBits E-Load",
    description: "E-Load API for mobile, game pins & cable top-ups",
    icon: Wifi,
    color: "text-violet-600 bg-violet-50",
    fields: [
      {
        key: "gbits_username",
        label: "Username",
        placeholder: "your_gbits_username",
        hint: "GBits API account username.",
        link: "https://gbits.ph",
      },
      {
        key: "gbits_password",
        label: "Password",
        placeholder: "your_gbits_password",
        secret: true,
        hint: "GBits API account password.",
      },
    ],
  },
  {
    id: "email",
    title: "Email (SMTP / Gmail)",
    description: "Welcome emails, expiry notices & payment follow-ups",
    icon: Mail,
    color: "text-emerald-600 bg-emerald-50",
    fields: [
      {
        key: "smtp_user",
        label: "Gmail Address",
        placeholder: "your@gmail.com",
        hint: "Gmail account used to send system emails.",
      },
      {
        key: "smtp_pass",
        label: "App Password",
        placeholder: "xxxx xxxx xxxx xxxx",
        secret: true,
        hint: "Generate at Google Account → Security → App Passwords.",
        link: "https://myaccount.google.com/apppasswords",
      },
    ],
  },
]

// ─── Secret Input ─────────────────────────────────────────────────────────────

function SecretInput({ value, onChange, placeholder, disabled }: {
  value: string; onChange: (v: string) => void; placeholder: string; disabled?: boolean
}) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input
        type={show ? "text" : "password"}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="pr-10 font-mono text-sm"
      />
      <button
        type="button"
        onClick={() => setShow(s => !s)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  )
}

// ─── Save Button ──────────────────────────────────────────────────────────────

function SaveButton({ saving, saved, onClick }: { saving: boolean; saved: boolean; onClick: () => void }) {
  return (
    <Button
      size="sm"
      onClick={onClick}
      disabled={saving}
      className={saved ? "bg-green-600 hover:bg-green-700 text-white" : "bg-slate-900 hover:bg-slate-800 text-white"}
    >
      {saving
        ? <><RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" />Saving…</>
        : saved
        ? <><CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />Saved!</>
        : <><Save className="h-3.5 w-3.5 mr-1.5" />Save</>
      }
    </Button>
  )
}

// ─── Webhook Status Badge ─────────────────────────────────────────────────────

function WebhookStatusBadge({ registered }: { registered: boolean | null }) {
  if (registered === null) return null
  return registered
    ? <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded-full"><CheckCircle2 className="h-3 w-3" /> Webhook Active</span>
    : <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full"><AlertCircle className="h-3 w-3" /> Not Registered</span>
}

// ─── Mobile API Reference Panel ──────────────────────────────────────────────

const MOBILE_ENDPOINTS = [
  {
    group: "Auth",
    endpoints: [
      { method: "POST", path: "/api/auth/staff",         desc: "Staff / cashier login — body: { username, pin } or { storeId, pin }" },
      { method: "POST", path: "/api/auth/owner",         desc: "Owner login — body: { email, pin } or { storeId, pin }" },
      { method: "GET",  path: "/api/auth/verify?id=X",   desc: "Check if user session is still valid — returns { valid, ts }" },
    ],
  },
  {
    group: "Products",
    endpoints: [
      { method: "GET",    path: "/api/pos/sync?storeId=X",           desc: "Full catalog sync on launch — returns { updated, deleted, syncTimestamp }" },
      { method: "GET",    path: "/api/pos/sync?storeId=X&since=T",   desc: "Incremental delta sync — only products changed since unix ms T" },
      { method: "GET",    path: "/api/products?storeId=X&pos=1",     desc: "Slim POS product list (server-cached)" },
      { method: "GET",    path: "/api/products?storeId=X&barcode=B", desc: "Lookup single product by barcode" },
      { method: "GET",    path: "/api/products?storeId=X&page=1&limit=20&search=Q&filter=all", desc: "Paginated product list — filter: all | low-stock | out-of-stock" },
      { method: "POST",   path: "/api/products",                     desc: "Create / upsert product" },
      { method: "PATCH",  path: "/api/products",                     desc: "Update product fields — body: { id, ...fields }" },
      { method: "DELETE", path: "/api/products?id=X",                desc: "Delete product (logs to deletedProduct for sync)" },
    ],
  },
  {
    group: "Categories",
    endpoints: [
      { method: "GET",    path: "/api/categories?storeId=X", desc: "Get all categories" },
      { method: "POST",   path: "/api/categories",           desc: "Create / upsert category — body: { id?, storeId, name, description }" },
      { method: "DELETE", path: "/api/categories?id=X",      desc: "Delete category" },
    ],
  },
  {
    group: "Sales",
    endpoints: [
      { method: "GET",   path: "/api/sales?storeId=X",                              desc: "Last 7 days sales (max 500) with items" },
      { method: "GET",   path: "/api/sales?storeId=X&from=YYYY-MM-DD&to=YYYY-MM-DD", desc: "Sales by date range (max 5000)" },
      { method: "GET",   path: "/api/sales?storeId=X&summary=1",                    desc: "Totals + status only — fast KPI reconcile" },
      { method: "POST",  path: "/api/sales",                                        desc: "Create sale — set Idempotency-Key header to prevent duplicates" },
      { method: "PATCH", path: "/api/sales",                                        desc: "Void sale — body: { id, status: 'voided', userId, userName }" },
    ],
  },
  {
    group: "Inventory",
    endpoints: [
      { method: "GET",  path: "/api/inventory-transactions?storeId=X",              desc: "Full inventory history" },
      { method: "GET",  path: "/api/inventory-transactions?storeId=X&productId=X",  desc: "History for a single product" },
      { method: "POST", path: "/api/inventory-transactions",                         desc: "Manual restock / adjustment — body: { storeId, productId, type, quantity, previousStock, newStock, notes }" },
    ],
  },
  {
    group: "Reports",
    endpoints: [
      { method: "GET", path: "/api/reports/summary?storeId=X",                              desc: "Daily KPI summary — grossSales, netProfit, txCount, itemsSold" },
      { method: "GET", path: "/api/reports/summary?storeId=X&from=YYYY-MM-DD&to=YYYY-MM-DD", desc: "KPI summary for date range" },
      { method: "GET", path: "/api/reports/tobacco?storeId=X",                              desc: "Tobacco-specific sales report" },
      { method: "GET", path: "/api/reports/tobacco?storeId=X&from=YYYY-MM-DD&to=YYYY-MM-DD", desc: "Tobacco report for date range" },
      { method: "GET", path: "/api/backup?storeId=X",                                       desc: "Full data export — products, sales (last 10k), daily summary" },
    ],
  },
  {
    group: "Cash Register",
    endpoints: [
      { method: "GET",  path: "/api/cash-register?storeId=X", desc: "Register state + last 100 movements" },
      { method: "POST", path: "/api/cash-register",           desc: "Actions: open | close | cash_in | cash_out — body: { storeId, action, amount?, notes?, createdBy }" },
    ],
  },
  {
    group: "Utang (Credit)",
    endpoints: [
      { method: "GET",    path: "/api/utang?storeId=X",        desc: "All utang records for store" },
      { method: "GET",    path: "/api/utang?search=Name",      desc: "Cross-store search by customer name (active + partial only)" },
      { method: "POST",   path: "/api/utang",                  desc: "Create utang record — deducts stock for items with productId" },
      { method: "PATCH",  path: "/api/utang",                  desc: "Update balance / status — body: { id, balance, status }" },
      { method: "DELETE", path: "/api/utang?id=X",             desc: "Delete utang record" },
      { method: "GET",    path: "/api/utang/payments?utangId=X", desc: "All payments for a utang record" },
      { method: "POST",   path: "/api/utang/payments",         desc: "Record payment — creates a sale record automatically" },
    ],
  },
  {
    group: "Loyalty",
    endpoints: [
      { method: "GET",    path: "/api/loyalty/customers?storeId=X",           desc: "All loyalty customers" },
      { method: "GET",    path: "/api/loyalty/customers?storeId=X&qrCode=X",  desc: "Lookup customer by QR code" },
      { method: "POST",   path: "/api/loyalty/customers",                     desc: "Create / upsert loyalty customer" },
      { method: "DELETE", path: "/api/loyalty/customers?id=X",                desc: "Delete loyalty customer" },
      { method: "POST",   path: "/api/loyalty/earn",                          desc: "Earn coins — body: { customerId, customerName, coins, saleTotal }" },
      { method: "POST",   path: "/api/loyalty/redeem",                        desc: "Redeem coins — body: { customerId, customerName, coins }" },
      { method: "GET",    path: "/api/loyalty/settings?storeId=X",            desc: "Loyalty settings — minRedeemCoins, coinValuePeso" },
      { method: "POST",   path: "/api/loyalty/settings",                      desc: "Save loyalty settings" },
      { method: "GET",    path: "/api/loyalty/rules",                         desc: "All loyalty rules (product-based coin earn rules)" },
      { method: "POST",   path: "/api/loyalty/rules",                         desc: "Create / upsert loyalty rule" },
      { method: "DELETE", path: "/api/loyalty/rules?id=X",                    desc: "Delete loyalty rule" },
      { method: "GET",    path: "/api/loyalty/transactions?customerId=X",     desc: "Coin transaction history for a customer" },
    ],
  },
  {
    group: "Store",
    endpoints: [
      { method: "GET",    path: "/api/store-settings?storeId=X",  desc: "Store settings (name, address, businessType, lat/lng, etc.)" },
      { method: "POST",   path: "/api/store-settings",            desc: "Save / upsert store settings" },
      { method: "GET",    path: "/api/store-users?externalId=X",  desc: "All staff users for a store" },
      { method: "POST",   path: "/api/store-users",               desc: "Create staff user — body: { externalId, name, username, pin, role, isActive }" },
      { method: "PATCH",  path: "/api/store-users",               desc: "Update user — body: { id, pin?, isActive?, role? }" },
      { method: "DELETE", path: "/api/store-users?id=X",          desc: "Delete staff user" },
      { method: "GET",    path: "/api/subscription?externalId=X", desc: "Subscription info — tier, features, status, endDate" },
      { method: "GET",    path: "/api/branches?mainExternalId=X", desc: "All active branches for a store" },
      { method: "POST",   path: "/api/branches",                  desc: "Create branch — body: { mainExternalId, branchExternalId, branchName, address, phone, ownerPin }" },
      { method: "PATCH",  path: "/api/branches",                  desc: "Update branch — body: { id, ...fields }" },
    ],
  },
  {
    group: "Expenses",
    endpoints: [
      { method: "GET",    path: "/api/store-expenses?storeId=X",                               desc: "All expenses (last 500)" },
      { method: "GET",    path: "/api/store-expenses?storeId=X&from=YYYY-MM-DD&to=YYYY-MM-DD", desc: "Expenses by date range" },
      { method: "GET",    path: "/api/store-expenses?storeId=X&category=utilities",            desc: "Expenses filtered by category" },
      { method: "POST",   path: "/api/store-expenses",    desc: "Create expense — date auto-set to PH time" },
      { method: "PATCH",  path: "/api/store-expenses",    desc: "Update expense — body: { id, ...fields }" },
      { method: "DELETE", path: "/api/store-expenses?id=X", desc: "Delete expense" },
    ],
  },
  {
    group: "E-Wallet Transactions",
    endpoints: [
      { method: "GET",    path: "/api/ewallet-transactions?storeId=X",                               desc: "Last 7 days e-wallet transactions (max 5000)" },
      { method: "GET",    path: "/api/ewallet-transactions?storeId=X&from=YYYY-MM-DD&to=YYYY-MM-DD", desc: "E-wallet transactions by date range" },
      { method: "POST",   path: "/api/ewallet-transactions",  desc: "Create e-wallet transaction — body: { storeId, type, provider, amount, commission, profit, customerName, customerNumber, referenceNumber }" },
      { method: "DELETE", path: "/api/ewallet-transactions?id=X", desc: "Delete e-wallet transaction" },
    ],
  },
  {
    group: "Commission Settings",
    endpoints: [
      { method: "GET",  path: "/api/commission-settings?storeId=X", desc: "Get commission rates (e-wallet, e-load fees)" },
      { method: "POST", path: "/api/commission-settings",           desc: "Save commission settings" },
    ],
  },
  {
    group: "E-Load",
    endpoints: [
      { method: "GET",  path: "/api/eload?storeId=X",                       desc: "Get available SKUs (cached 5 min)" },
      { method: "GET",  path: "/api/eload?storeId=X&action=balance",        desc: "Get GBits e-load wallet balance" },
      { method: "GET",  path: "/api/eload?storeId=X&action=status&txnId=X", desc: "Check e-load transaction status" },
      { method: "GET",  path: "/api/eload?storeId=X&action=refresh-skus",   desc: "Force refresh SKU cache" },
      { method: "POST", path: "/api/eload",                                  desc: "Buy e-load — body: { storeId, promoId, address, amount }" },
      { method: "GET",  path: "/api/eload-wallet?storeId=X",                desc: "Get e-load wallet balance" },
      { method: "POST", path: "/api/eload-wallet",                          desc: "Create PayMongo top-up link — body: { storeId, amount }" },
    ],
  },
  {
    group: "Bill Payments",
    endpoints: [
      { method: "GET",    path: "/api/bill-payments?storeId=X",                               desc: "Last 7 days bill payments" },
      { method: "GET",    path: "/api/bill-payments?storeId=X&from=YYYY-MM-DD&to=YYYY-MM-DD", desc: "Bill payments by date range" },
      { method: "POST",   path: "/api/bill-payments",    desc: "Create bill payment — body: { storeId, billerName, accountNumber, amount, serviceFee, customerName, notes }" },
      { method: "DELETE", path: "/api/bill-payments?id=X", desc: "Delete bill payment" },
      { method: "GET",    path: "/api/bill-payments/products", desc: "Get Xendit biller product list" },
    ],
  },
  {
    group: "Delivery",
    endpoints: [
      { method: "GET",   path: "/api/delivery/orders?storeId=X", desc: "All delivery orders for store" },
      { method: "POST",  path: "/api/delivery/orders",           desc: "Create delivery order" },
      { method: "PATCH", path: "/api/delivery/orders",           desc: "Update order status — body: { id, status }" },
      { method: "GET",   path: "/api/delivery/settings?storeId=X", desc: "Delivery settings for store" },
      { method: "POST",  path: "/api/delivery/settings",           desc: "Save delivery settings" },
      { method: "GET",   path: "/api/delivery/stores",             desc: "All stores with delivery enabled" },
      { method: "GET",   path: "/api/delivery/search?q=keyword",   desc: "Search delivery-enabled products across stores" },
    ],
  },
  {
    group: "Checklists",
    endpoints: [
      { method: "GET",    path: "/api/checklists?userId=X", desc: "All checklists for a user" },
      { method: "POST",   path: "/api/checklists",          desc: "Create checklist (no id) or update (with id)" },
      { method: "DELETE", path: "/api/checklists?id=X",     desc: "Delete checklist" },
    ],
  },
  {
    group: "Elistas (Shopping Lists)",
    endpoints: [
      { method: "GET",    path: "/api/elistas?userId=X", desc: "All shopping lists for a user" },
      { method: "POST",   path: "/api/elistas",          desc: "Create (no id) or update (with id) shopping list" },
      { method: "DELETE", path: "/api/elistas?id=X",     desc: "Delete shopping list" },
    ],
  },
  {
    group: "Realtime (SSE)",
    endpoints: [
      { method: "GET", path: "/api/realtime?storeId=X", desc: "Server-Sent Events stream — listens for products_changed, sales_changed, utang_records_changed, ewallet_transactions_changed" },
    ],
  },
  {
    group: "Audit Logs",
    endpoints: [
      { method: "GET", path: "/api/audit-logs?storeId=X",                               desc: "All audit logs for store" },
      { method: "GET", path: "/api/audit-logs?storeId=X&from=YYYY-MM-DD&to=YYYY-MM-DD", desc: "Audit logs by date range" },
    ],
  },
  {
    group: "Upload",
    endpoints: [
      { method: "POST", path: "/api/upload", desc: "Upload product image — multipart/form-data, returns { url }" },
    ],
  },
]

const METHOD_COLORS: Record<string, string> = {
  GET:    "bg-blue-50 text-blue-700 border-blue-200",
  POST:   "bg-green-50 text-green-700 border-green-200",
  PATCH:  "bg-amber-50 text-amber-700 border-amber-200",
  DELETE: "bg-red-50 text-red-700 border-red-200",
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <button onClick={copy} className="p-1 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors shrink-0">
      {copied ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  )
}

function MobileApiPanel({ baseUrl }: { baseUrl: string }) {
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ Auth: true, Sales: true })
  const toggle = (g: string) => setOpenGroups(s => ({ ...s, [g]: !s[g] }))

  return (
    <div className="space-y-2">
      {MOBILE_ENDPOINTS.map(group => (
        <div key={group.group} className="border border-slate-200 rounded-xl overflow-hidden">
          <button
            onClick={() => toggle(group.group)}
            className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-slate-100 transition-colors text-left"
          >
            <span className="text-sm font-semibold text-slate-700">{group.group}</span>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">{group.endpoints.length} endpoints</span>
              {openGroups[group.group]
                ? <ChevronUp className="h-4 w-4 text-slate-400" />
                : <ChevronDown className="h-4 w-4 text-slate-400" />}
            </div>
          </button>
          {openGroups[group.group] && (
            <div className="divide-y divide-slate-100">
              {group.endpoints.map((ep, i) => (
                <div key={i} className="flex items-start gap-3 px-4 py-3 bg-white hover:bg-slate-50 transition-colors">
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded border shrink-0 mt-0.5 ${METHOD_COLORS[ep.method]}`}>
                    {ep.method}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1">
                      <code className="text-xs font-mono text-slate-800 break-all">{baseUrl}{ep.path}</code>
                      <CopyButton text={`${baseUrl}${ep.path}`} />
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{ep.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function ApiKeysTab() {
  const { toast } = useToast()
  const [values, setValues]           = useState<Record<string, string>>({})
  const [loading, setLoading]         = useState(true)
  const [saving, setSaving]           = useState<string | null>(null)
  const [saved, setSaved]             = useState<Record<string, boolean>>({})
  const [payoutProvider, setPayoutProvider] = useState("paymongo")
  const [webhookStatus, setWebhookStatus]         = useState<boolean | null>(null)
  const [webhookChecking, setWebhookChecking]     = useState(false)
  const [webhookRegistering, setWebhookRegistering] = useState(false)
  const [baseUrl, setBaseUrl] = useState("")

  const checkWebhook = async () => {
    setWebhookChecking(true)
    try {
      const res = await fetch("/api/paymongo/webhook-register")
      const data = await res.json()
      setWebhookStatus(data.registered ?? false)
    } catch {
      setWebhookStatus(false)
    } finally {
      setWebhookChecking(false)
    }
  }

  const registerWebhook = async () => {
    setWebhookRegistering(true)
    try {
      const res = await fetch("/api/paymongo/webhook-register", { method: "POST" })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setWebhookStatus(true)
      toast({ title: data.reused ? "Webhook already active" : "Webhook registered!", description: data.message })
    } catch (err: any) {
      toast({ title: "Webhook registration failed", description: err.message, variant: "destructive" })
    } finally {
      setWebhookRegistering(false)
    }
  }

  useEffect(() => {
    fetch("/api/management/api-keys")
      .then(r => r.json())
      .then(d => {
        setValues(d.data ?? {})
        setPayoutProvider(d.data?.payout_provider ?? "paymongo")
      })
      .catch(() => {})
      .finally(() => setLoading(false))
    checkWebhook()
    if (typeof window !== "undefined") setBaseUrl(window.location.origin)
  }, [])

  const set = (key: string, val: string) => setValues(v => ({ ...v, [key]: val }))

  const markSaved = (id: string) => {
    setSaved(s => ({ ...s, [id]: true }))
    setTimeout(() => setSaved(s => ({ ...s, [id]: false })), 3000)
  }

  const saveSection = async (sectionId: string, keys: string[]) => {
    setSaving(sectionId)
    const payload: Record<string, string> = {}
    keys.forEach(k => { payload[k] = values[k] ?? "" })
    try {
      const res = await fetch("/api/management/api-keys", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error()
      markSaved(sectionId)
      toast({ title: "Keys saved", description: "Changes take effect immediately." })
    } catch {
      toast({ title: "Failed to save", variant: "destructive" })
    } finally {
      setSaving(null)
    }
  }

  const savePayoutProvider = async () => {
    setSaving("provider")
    try {
      await fetch("/api/management/api-keys", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payout_provider: payoutProvider }),
      })
      markSaved("provider")
      toast({ title: "Payout provider updated" })
    } catch {
      toast({ title: "Failed to save", variant: "destructive" })
    } finally {
      setSaving(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <RefreshCw className="h-5 w-5 animate-spin text-slate-400" />
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-3xl">

      {/* Page header */}
      <div>
        <h2 className="text-base font-semibold text-slate-900">API Keys &amp; Integrations</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage payment providers, e-load credentials, and email settings. Keys are stored securely in the database.
        </p>
      </div>

      {/* ── Mobile API Reference ──────────────────────────────────────────── */}
      <Card>
        <CardHeader className="pb-3 border-b bg-slate-50 rounded-t-lg">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-violet-100 text-violet-600 flex items-center justify-center shrink-0">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-sm font-semibold text-slate-900">Mobile App API Reference</CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">All endpoints your React Native team needs — tap any URL to copy</p>
            </div>
            <a
              href="/docs/MOBILE_API_REFERENCE.md"
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto text-xs text-blue-500 hover:text-blue-700 flex items-center gap-1 shrink-0"
            >
              Full docs <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </CardHeader>
        <CardContent className="p-5 space-y-4">
          {/* Base URL */}
          <div className="space-y-1.5">
            <Label className="text-sm font-medium text-slate-700">Base URL</Label>
            <div className="flex gap-2">
              <Input
                value={baseUrl}
                onChange={e => setBaseUrl(e.target.value)}
                placeholder="https://your-domain.com"
                className="font-mono text-sm"
              />
              <CopyButton text={baseUrl} />
            </div>
            <p className="text-xs text-slate-400">Auto-detected from current origin. Override if your app uses a custom domain.</p>
          </div>

          {/* Endpoint list */}
          <MobileApiPanel baseUrl={baseUrl} />

          {/* Quick-start note */}
          <div className="bg-violet-50 border border-violet-200 rounded-xl px-4 py-3 space-y-1">
            <p className="text-xs font-semibold text-violet-800">React Native quick-start</p>
            <ol className="text-xs text-violet-700 space-y-0.5 list-decimal list-inside">
              <li>Call <code className="font-mono">GET /api/pos/sync?storeId=X</code> on launch — store the <code className="font-mono">syncTimestamp</code></li>
              <li>On next open call <code className="font-mono">/api/pos/sync?storeId=X&since=T</code> for delta only</li>
              <li>Queue sales locally when offline, flush via <code className="font-mono">POST /api/sales</code> with <code className="font-mono">Idempotency-Key</code> header</li>
              <li>Reconcile totals with <code className="font-mono">GET /api/sales?storeId=X&summary=1</code></li>
            </ol>
          </div>
        </CardContent>
      </Card>

      {/* ── Payout Provider ───────────────────────────────────────────────── */}
      <Card>
        <CardHeader className="pb-3 border-b bg-slate-50 rounded-t-lg">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                <Settings2 className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-sm font-semibold text-slate-900">Active Payout Provider</CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">Which provider handles Send Funds disbursements</p>
              </div>
            </div>
            <SaveButton
              saving={saving === "provider"}
              saved={!!saved.provider}
              onClick={savePayoutProvider}
            />
          </div>
        </CardHeader>
        <CardContent className="p-5">
          <div className="grid grid-cols-3 gap-3">
            {[
              { id: "paymongo", label: "PayMongo", badge: "Recommended", activeColor: "border-rose-500 bg-rose-50 text-rose-700" },
              { id: "xendit",   label: "Xendit",   badge: null,          activeColor: "border-blue-500 bg-blue-50 text-blue-700" },
              { id: "hitpay",   label: "HitPay",   badge: null,          activeColor: "border-indigo-500 bg-indigo-50 text-indigo-700" },
            ].map(p => (
              <button
                key={p.id}
                onClick={() => setPayoutProvider(p.id)}
                className={`relative flex flex-col items-center justify-center gap-1 py-4 rounded-xl border-2 text-sm font-semibold transition-all ${
                  payoutProvider === p.id
                    ? p.activeColor + " shadow-sm"
                    : "border-slate-200 text-slate-500 hover:border-slate-300 bg-white"
                }`}
              >
                {p.badge && (
                  <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[10px] font-bold bg-rose-500 text-white px-2 py-0.5 rounded-full whitespace-nowrap">
                    {p.badge}
                  </span>
                )}
                {p.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* ── API Key Sections ──────────────────────────────────────────────── */}
      {SECTIONS.map(section => {
        const Icon = section.icon
        const isSaving = saving === section.id
        const isSaved  = !!saved[section.id]
        const isPaymongo = section.id === "paymongo"
        return (
          <Card key={section.id}>
            <CardHeader className="pb-3 border-b bg-slate-50 rounded-t-lg">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${section.color}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-sm font-semibold text-slate-900">{section.title}</CardTitle>
                      {section.badge && (
                        <Badge variant="outline" className="text-[10px] font-semibold text-rose-600 border-rose-200 bg-rose-50 py-0">
                          {section.badge}
                        </Badge>
                      )}
                      {isPaymongo && <WebhookStatusBadge registered={webhookStatus} />}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{section.description}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {isPaymongo && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={webhookStatus ? checkWebhook : registerWebhook}
                      disabled={webhookChecking || webhookRegistering}
                      className="border-rose-200 text-rose-700 hover:bg-rose-50 text-xs"
                    >
                      {webhookChecking || webhookRegistering
                        ? <><RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" />{webhookChecking ? "Checking…" : "Registering…"}</>
                        : webhookStatus
                        ? <><RefreshCw className="h-3.5 w-3.5 mr-1.5" />Re-check</>
                        : <><Webhook className="h-3.5 w-3.5 mr-1.5" />Register Webhook</>
                      }
                    </Button>
                  )}
                  <SaveButton
                    saving={isSaving}
                    saved={isSaved}
                    onClick={() => saveSection(section.id, section.fields.map(f => f.key))}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              {section.fields.map(field => (
                <div key={field.key} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                      {field.secret && <Key className="h-3 w-3 text-slate-400" />}
                      {field.label}
                    </Label>
                    {field.link && (
                      <a
                        href={field.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-blue-500 hover:text-blue-700 flex items-center gap-1 transition-colors"
                      >
                        Get key <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  {field.secret ? (
                    <SecretInput
                      value={values[field.key] ?? ""}
                      onChange={v => set(field.key, v)}
                      placeholder={field.placeholder}
                    />
                  ) : (
                    <Input
                      value={values[field.key] ?? ""}
                      onChange={e => set(field.key, e.target.value)}
                      placeholder={field.placeholder}
                      className="font-mono text-sm"
                    />
                  )}
                  {field.hint && (
                    <p className="text-xs text-slate-400 flex items-start gap-1.5">
                      <AlertCircle className="h-3 w-3 mt-0.5 shrink-0 text-slate-300" />
                      {field.hint}
                    </p>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )
      })}

      {/* ── Info banner ───────────────────────────────────────────────────── */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl px-5 py-4 flex gap-3">
        <AlertCircle className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
        <div className="text-xs text-blue-800 space-y-1">
          <p className="font-semibold">Keys are stored securely</p>
          <p>All keys are saved to the database and read at request time — no server restart required. Secret keys are never returned to the browser after saving.</p>
        </div>
      </div>

    </div>
  )
}
