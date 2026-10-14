"use client"

import { useState, useEffect, useRef } from "react"
import {
  Plus, Search, LayoutGrid, List as ListIcon, Barcode,
  Download, Printer, Trash2, Edit, Package, AlertTriangle,
  XCircle, DollarSign, RefreshCw, Upload, FileText,
  CheckCircle2, XCircle as XCircleIcon, TrendingUp, Activity,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useToast } from "@/hooks/use-toast"
import { offlineGetProducts, offlineGetCategories } from "@/lib/offline/services"
import { Label } from "@/components/ui/label"
import type { Product, Category } from "@/lib/firebase/types"
import { getStoreId } from "@/lib/store-id"
import { AddProductDialog } from "@/components/inventory/add-product-dialog"
import { EditProductDialog } from "@/components/inventory/edit-product-dialog"
import { CategoryManager } from "@/components/inventory/category-manager"
import { DefaultProductImage } from "@/components/ui/default-product-image"
import { MobileAppShell } from "@/components/mobile-app-shell"
import { FloatingActionButton } from "@/components/ui/floating-action-button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useBusinessConfig } from "@/hooks/use-business-config"
import { useSubscription } from "@/hooks/use-subscription"
import { forceProductSync } from "@/lib/pos/product-store"

// ── Shimmer primitive ─────────────────────────────────────────────────────────
function Shimmer({ className = "" }: { className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-lg bg-muted ${className}`}>
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.4s_infinite] bg-gradient-to-r from-transparent via-white/60 to-transparent" />
    </div>
  )
}

function S({ className }: { className?: string }) {
  return <div className={`animate-pulse bg-gray-200 rounded-xl ${className ?? ""}`} />
}

function MobileStatsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3">
      {[1,2,3,4].map(i => (
        <div key={i} className="bg-white rounded-2xl border p-3 space-y-2">
          <Shimmer className="h-3 w-20" />
          <Shimmer className="h-5 w-28" />
          <Shimmer className="h-3 w-16" />
        </div>
      ))}
    </div>
  )
}

function MobileGridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="bg-white border rounded-2xl overflow-hidden">
          <S className="w-full h-28 rounded-none" />
          <div className="p-3 space-y-2">
            <S className="w-3/4 h-3.5" />
            <S className="w-16 h-5" />
            <S className="w-24 h-3" />
          </div>
        </div>
      ))}
    </div>
  )
}

function DesktopStatsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {[1,2,3,4].map(i => (
        <div key={i} className="bg-white rounded-2xl border p-4 space-y-3">
          <Shimmer className="h-3 w-28" />
          <Shimmer className="h-6 w-32" />
          <Shimmer className="h-3 w-24" />
        </div>
      ))}
    </div>
  )
}

function DesktopGridSkeleton({ count }: { count: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white rounded-2xl border overflow-hidden">
          <S className="w-full h-28 rounded-none" />
          <div className="p-3 space-y-2">
            <S className="w-3/4 h-3" />
            <S className="w-16 h-4" />
            <S className="w-20 h-3" />
          </div>
        </div>
      ))}
    </div>
  )
}

function DesktopTableSkeleton({ count }: { count: number }) {
  return (
    <div className="bg-white rounded-2xl border overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead><TableHead>Barcode</TableHead>
            <TableHead>Stock</TableHead><TableHead>Cost</TableHead>
            <TableHead>Price</TableHead><TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: count }).map((_, i) => (
            <TableRow key={i}>
              <TableCell><S className="h-4 w-40" /></TableCell>
              <TableCell><S className="h-4 w-28" /></TableCell>
              <TableCell><S className="h-4 w-10" /></TableCell>
              <TableCell><S className="h-4 w-14" /></TableCell>
              <TableCell><S className="h-4 w-14" /></TableCell>
              <TableCell><div className="flex justify-end gap-2"><S className="h-8 w-16" /><S className="h-8 w-20" /></div></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

// ── CSV helpers ────────────────────────────────────────────────────────────────
const SAMPLE_CSV_HEADERS = ["name","barcode","category","unit","cost","price","stock","description"]
const SAMPLE_CSV_ROWS = [
  ["Coca-Cola 1.5L","4902102141123","Beverages","bottle","55","70","24","Softdrink 1.5 liter"],
  ["Lucky Me Pancit Canton","4800016010016","Noodles","pack","8","12","100","Original flavor"],
  ["Tide Powder 66g","4902430153003","Household","sachet","10","15","50","Laundry detergent"],
  ["Marlboro Red","5000159461048","Tobacco","stick","5","7","200","Per stick"],
  ["Kopiko 3-in-1","8850006110019","Beverages","sachet","6","9","80","Coffee mix"],
]

function downloadSampleCSV() {
  const rows = [SAMPLE_CSV_HEADERS, ...SAMPLE_CSV_ROWS]
  const csv = rows.map(r => r.map(v => `"${v.replace(/"/g,'""')}"`).join(",")).join("\n")
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" })
  const a = document.createElement("a")
  a.href = URL.createObjectURL(blob)
  a.download = "saripos-bulk-upload-sample.csv"
  document.body.appendChild(a); a.click(); document.body.removeChild(a)
}

interface ParsedRow {
  row: number; name: string; barcode: string; category: string
  unit: string; cost: number; price: number; stock: number
  description: string; errors: string[]
}

function parseCSV(text: string): ParsedRow[] {
  const lines = text.trim().split(/\r?\n/)
  if (lines.length < 2) return []
  const header = lines[0].split(",").map(h => h.replace(/^"|"$/g,"").trim().toLowerCase())
  const idx = (k: string) => header.indexOf(k)
  return lines.slice(1).map((line, i) => {
    const cols: string[] = []
    let cur = "", inQ = false
    for (let ci = 0; ci < line.length; ci++) {
      const ch = line[ci]
      if (ch === '"') { inQ = !inQ }
      else if (ch === "," && !inQ) { cols.push(cur.trim()); cur = "" }
      else cur += ch
    }
    cols.push(cur.trim())
    const get = (n: number) => n >= 0 ? (cols[n] ?? "").replace(/^"|"$/g,"").trim() : ""
    const errors: string[] = []
    const name = get(idx("name")), barcode = get(idx("barcode"))
    const cost = parseFloat(get(idx("cost"))), price = parseFloat(get(idx("price"))), stock = parseInt(get(idx("stock")))
    if (!name) errors.push("Name required")
    if (!barcode) errors.push("Barcode required")
    if (isNaN(cost) || cost < 0) errors.push("Invalid cost")
    if (isNaN(price) || price < 0) errors.push("Invalid price")
    if (isNaN(stock) || stock < 0) errors.push("Invalid stock")
    return {
      row: i + 2, name, barcode,
      category: get(idx("category")) || "Uncategorized",
      unit: get(idx("unit")) || "pc",
      cost: isNaN(cost) ? 0 : cost, price: isNaN(price) ? 0 : price,
      stock: isNaN(stock) ? 0 : stock,
      description: get(idx("description")), errors,
    }
  }).filter(r => r.name || r.barcode)
}

// ── Page ───────────────────────────────────────────────────────────────────────
export default function InventoryPage() {
  const cfg = useBusinessConfig()
  const { features, tier } = useSubscription()
  const canExport = features.exportData && tier !== "basic"
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid")
  const [selectedProductForBarcode, setSelectedProductForBarcode] = useState<Product | null>(null)
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [editProduct, setEditProduct] = useState<Product | null>(null)
  const [restockProduct, setRestockProduct] = useState<Product | null>(null)
  const [restockQty, setRestockQty] = useState("")
  const [bulkOpen, setBulkOpen] = useState(false)
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([])
  const [bulkUploading, setBulkUploading] = useState(false)
  const [activeTab, setActiveTab] = useState("products")
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [pageChanging, setPageChanging] = useState(false)
  const [showBatchPrint, setShowBatchPrint] = useState(false)
  const [batchCategory, setBatchCategory] = useState("all")
  const [stats, setStats] = useState({ productCount: 0, totalItems: 0, stockValue: 0, lowStock: 0, outOfStock: 0 })
  const PAGE_SIZE = 20
  const { toast } = useToast()
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const storeId = getStoreId()
    if (!storeId) return
    Promise.all([
      fetchProducts(1, "", "all"),
      fetch(`/api/categories?storeId=${storeId}`)
        .then(r => r.json())
        .then(({ data }) => { if (data?.length) setCategories(data) })
        .catch(async () => { const d = await offlineGetCategories(); if (d.length) setCategories(d) }),
    ])
  }, [])

  const fetchProducts = async (page: number, search: string, filter: string) => {
    setLoading(true)
    try {
      const storeId = getStoreId()
      if (!storeId) return
      const params = new URLSearchParams({ storeId, page: String(page), limit: String(PAGE_SIZE), filter })
      if (search) params.set("search", search)
      const res = await fetch(`/api/products?${params}`)
      const json = await res.json()
      if (json.data) setProducts(json.data)
      if (json.totalPages) setTotalPages(json.totalPages)
      if (json.stats) setStats(json.stats)
    } catch {
      const offline = await offlineGetProducts()
      if (offline.length) setProducts(offline)
    } finally {
      setLoading(false)
    }
  }

  const loadProducts = () => fetchProducts(currentPage, searchTerm, activeTab === "products" ? "all" : activeTab)

  const loadCategories = async () => {
    try {
      const storeId = getStoreId()
      if (!storeId) return
      const res = await fetch(`/api/categories?storeId=${storeId}`)
      const { data } = await res.json()
      if (data?.length > 0) setCategories(data)
    } catch {
      const offline = await offlineGetCategories()
      if (offline.length > 0) setCategories(offline)
    }
  }

  const handleDeleteProduct = async (id: string) => {
    if (!confirm("Are you sure you want to delete this product?")) return
    setProducts(p => p.filter(x => x.id !== id))
    setStats(s => ({ ...s, productCount: s.productCount - 1 }))
    try {
      const res = await fetch(`/api/products?id=${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Failed")
      toast({ title: "Product deleted" })
      forceProductSync(getStoreId() || "").catch(() => {})
    } catch {
      loadProducts()
      toast({ title: "Error", description: "Failed to delete product", variant: "destructive" })
    }
  }

  const handleRestock = async () => {
    if (!restockProduct) return
    const qty = parseInt(restockQty)
    if (isNaN(qty)) return
    try {
      const newStock = restockProduct.stock + qty
      await fetch("/api/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: restockProduct.id, stock: newStock }),
      })
      toast({ title: "Stock updated", description: `${restockProduct.name}: ${restockProduct.stock} → ${newStock}` })
      setProducts(p => p.map(x => x.id === restockProduct.id ? { ...x, stock: newStock } : x))
      setRestockProduct(null); setRestockQty("")
      forceProductSync(getStoreId() || "").catch(() => {})
    } catch {
      toast({ title: "Error", description: "Failed to update stock", variant: "destructive" })
    }
  }

  const handleSearchChange = (val: string) => {
    setSearchTerm(val); setCurrentPage(1)
    if (searchDebounce.current) clearTimeout(searchDebounce.current)
    searchDebounce.current = setTimeout(() => {
      fetchProducts(1, val, activeTab === "products" ? "all" : activeTab)
    }, 400)
  }

  const handleTabChange = (val: string) => {
    setActiveTab(val); setCurrentPage(1)
    if (val !== "categories") fetchProducts(1, searchTerm, val === "products" ? "all" : val)
  }

  const handlePageChange = (p: number) => {
    setPageChanging(true); setCurrentPage(p)
    window.scrollTo({ top: 0, behavior: "smooth" })
    fetchProducts(p, searchTerm, activeTab === "products" ? "all" : activeTab)
      .finally(() => setPageChanging(false))
  }

  const getStockBadge = (stock: number) => {
    if (stock === 0) return <span className="text-[10px] font-bold text-white bg-red-500 px-1.5 py-0.5 rounded-full">OUT</span>
    if (stock <= 5) return <span className="text-[10px] font-bold text-white bg-yellow-500 px-1.5 py-0.5 rounded-full">LOW</span>
    return null
  }

  // ── Barcode / print helpers ────────────────────────────────────────────────
  const getBarcodeUrl = (barcode: string) =>
    `https://bwipjs-api.metafloor.com/?bcid=code128&text=${barcode}&scale=3&includetext&backgroundcolor=ffffff`
  const getStoreName = () => localStorage.getItem("storeName") || "MY STORE"
  const tagStyles = `*{margin:0;padding:0;box-sizing:border-box}body{font-family:Arial,sans-serif}.tags-container{display:flex;flex-wrap:wrap;gap:4px;padding:4px}.tag{width:48mm;height:30mm;border:1px solid #ccc;padding:2mm 3mm;display:flex;flex-direction:column;align-items:center;justify-content:center;page-break-inside:avoid;overflow:hidden}.store-name{font-size:7px;font-weight:bold;text-transform:uppercase;letter-spacing:.5px;margin-bottom:1px}.product-name{font-size:8px;font-weight:600;text-align:center;line-height:1.2;max-height:20px;overflow:hidden;margin-bottom:2px}.barcode-img{height:18px;max-width:90%;object-fit:contain}.barcode-num{font-size:7px;font-family:monospace;margin-top:1px}.price{font-size:10px;font-weight:bold;margin-top:2px}@media print{body{margin:0}.tag{border:1px dashed #999}}`
  const priceTagHTML = (p: Product) => {
    const price = p.onSale && p.salePrice ? p.salePrice : p.price
    return `<div class="tag"><div class="store-name">${getStoreName().toUpperCase()}</div><div class="product-name">${p.name}</div><img class="barcode-img" src="${getBarcodeUrl(p.barcode)}" /><div class="barcode-num">${p.barcode}</div><div class="price">PRICE: ₱${price.toFixed(2)}</div></div>`
  }
  const printSingleTag = (p: Product) => {
    const win = window.open("","_blank"); if (!win) return
    win.document.write(`<html><head><style>${tagStyles}</style></head><body><div class="tags-container">${priceTagHTML(p)}</div><script>window.onload=()=>{window.print();window.close()}<\/script></body></html>`)
    win.document.close()
  }
  const printBatchTags = (list: Product[]) => {
    const win = window.open("","_blank"); if (!win) return
    win.document.write(`<html><head><style>${tagStyles}</style></head><body><div class="tags-container">${list.map(p => priceTagHTML(p)).join("")}</div><script>window.onload=()=>{window.print();window.close()}<\/script></body></html>`)
    win.document.close()
  }
  const downloadBarcode = async (product: Product) => {
    try {
      const blob = await fetch(getBarcodeUrl(product.barcode)).then(r => r.blob())
      const barcodeUrl = URL.createObjectURL(blob)
      const img = new Image(); img.src = barcodeUrl
      img.onload = () => {
        const price = product.onSale && product.salePrice ? product.salePrice : product.price
        const W = 380, H = 240
        const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H
        const ctx = canvas.getContext("2d")!
        ctx.fillStyle = "#fff"; ctx.fillRect(0,0,W,H)
        ctx.strokeStyle = "#000"; ctx.lineWidth = 2; ctx.strokeRect(1,1,W-2,H-2)
        ctx.font = "bold 14px Arial"; ctx.fillStyle = "#000"; ctx.textAlign = "center"
        ctx.fillText(getStoreName().toUpperCase(), W/2, 22)
        ctx.font = "bold 16px Arial"
        ctx.fillText(product.name.length > 30 ? product.name.slice(0,30)+"..." : product.name, W/2, 44)
        const bW = Math.min(img.width, W-40), bH = Math.min(img.height, 70)
        ctx.drawImage(img, (W-bW)/2, 56, bW, bH)
        ctx.font = "12px monospace"; ctx.fillText(product.barcode, W/2, 56+bH+16)
        ctx.font = "bold 22px Arial"; ctx.fillText(`PRICE: ₱${price.toFixed(2)}`, W/2, 56+bH+44)
        const link = document.createElement("a"); link.href = canvas.toDataURL("image/png")
        link.download = `${product.name}-pricetag.png`; link.click()
      }
    } catch { toast({ title: "Error", description: "Failed to download barcode", variant: "destructive" }) }
  }

  const handleBulkFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    const reader = new FileReader()
    reader.onload = ev => setParsedRows(parseCSV(ev.target?.result as string))
    reader.readAsText(file); e.target.value = ""
  }

  const handleBulkUpload = async () => {
    const valid = parsedRows.filter(r => r.errors.length === 0)
    if (!valid.length) return
    setBulkUploading(true)
    try {
      const storeId = getStoreId()
      await Promise.all(valid.map(r =>
        fetch("/api/products", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ storeId, name: r.name, barcode: r.barcode, category: r.category, unit: r.unit, cost: r.cost, price: r.price, stock: r.stock, description: r.description }),
        })
      ))
      toast({ title: `✅ Uploaded ${valid.length} product${valid.length > 1 ? "s" : ""}` })
      setBulkOpen(false); setParsedRows([])
      fetchProducts(currentPage, searchTerm, activeTab === "products" ? "all" : activeTab)
      forceProductSync(getStoreId() || "").catch(() => {})
    } catch (err: any) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" })
    } finally { setBulkUploading(false) }
  }

  // ── Pagination ─────────────────────────────────────────────────────────────
  const PaginationBar = ({ total, page, onChange }: { total: number; page: number; onChange: (p: number) => void }) => {
    if (total <= 1) return null
    return (
      <div className="flex items-center justify-center gap-1 pt-3">
        <button onClick={() => onChange(1)} disabled={page===1} className="px-2 py-1 text-xs rounded-lg border disabled:opacity-40 hover:bg-muted transition-colors">«</button>
        <button onClick={() => onChange(page-1)} disabled={page===1} className="px-2 py-1 text-xs rounded-lg border disabled:opacity-40 hover:bg-muted transition-colors">‹</button>
        {Array.from({length:total},(_,i)=>i+1)
          .filter(p=>p===1||p===total||Math.abs(p-page)<=1)
          .reduce<(number|"...")[]>((acc,p,i,arr)=>{
            if(i>0&&(p as number)-(arr[i-1] as number)>1) acc.push("...")
            acc.push(p); return acc
          },[])
          .map((p,i)=>p==="..."
            ? <span key={`e${i}`} className="px-1 text-xs text-muted-foreground">…</span>
            : <button key={p} onClick={()=>onChange(p as number)} className={`px-2.5 py-1 text-xs rounded-lg border transition-colors ${p===page?"bg-indigo-600 text-white border-indigo-600":"hover:bg-muted"}`}>{p}</button>
          )}
        <button onClick={() => onChange(page+1)} disabled={page===total} className="px-2 py-1 text-xs rounded-lg border disabled:opacity-40 hover:bg-muted transition-colors">›</button>
        <button onClick={() => onChange(total)} disabled={page===total} className="px-2 py-1 text-xs rounded-lg border disabled:opacity-40 hover:bg-muted transition-colors">»</button>
        <span className="ml-2 text-xs text-muted-foreground">{page}/{total}</span>
      </div>
    )
  }

  // ── Desktop product list ───────────────────────────────────────────────────
  const renderProductList = () => (
    <>
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search products..." value={searchTerm} onChange={e => handleSearchChange(e.target.value)}
            className="pl-9 h-10 rounded-xl border border-border/60 bg-white/80" />
        </div>
        <div className="flex items-center bg-white border border-border/60 rounded-xl overflow-hidden">
          <button onClick={() => setViewMode("grid")}
            className={`px-3 py-2 transition-colors ${viewMode==="grid" ? "bg-indigo-600 text-white" : "text-muted-foreground hover:bg-muted"}`}>
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button onClick={() => setViewMode("list")}
            className={`px-3 py-2 transition-colors ${viewMode==="list" ? "bg-indigo-600 text-white" : "text-muted-foreground hover:bg-muted"}`}>
            <ListIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {pageChanging ? (
        viewMode === "grid" ? <DesktopGridSkeleton count={PAGE_SIZE} /> : <DesktopTableSkeleton count={PAGE_SIZE} />
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {products.map(product => (
            <div key={product.id} className="bg-white rounded-2xl border border-border/40 overflow-hidden shadow-sm hover:shadow-md transition-shadow">
              <div className="relative w-full h-28 bg-muted">
                {product.imageUrl
                  ? <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" loading="lazy" decoding="async" />
                  : <DefaultProductImage />}
                {product.stock === 0 && (
                  <div className="absolute inset-0 bg-background/80 flex items-center justify-center">
                    <span className="text-xs font-bold text-red-600">Out of Stock</span>
                  </div>
                )}
                {product.onSale && product.salePrice && product.stock > 0 && (
                  <div className="absolute top-1.5 left-1.5 bg-red-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full">SALE</div>
                )}
              </div>
              <div className="p-2.5">
                <div className="font-semibold text-xs truncate mb-1" title={product.name}>{product.name}</div>
                {product.onSale && product.salePrice ? (
                  <div className="flex items-center gap-1">
                    <span className="text-sm font-black text-red-500">₱{product.salePrice}</span>
                    <span className="text-[10px] line-through text-muted-foreground">₱{product.price}</span>
                  </div>
                ) : (
                  <div className="text-sm font-black text-indigo-600">₱{product.price}</div>
                )}
                <div className="flex items-center justify-between mt-0.5">
                  <div className="text-[10px] text-muted-foreground">Stock: {product.stock}</div>
                  {getStockBadge(product.stock)}
                </div>
                <div className="text-[10px] text-muted-foreground">Cost: ₱{product.cost}</div>
                <div className="flex gap-1 mt-2">
                  <button onClick={() => setEditProduct(product)} className="h-7 w-7 rounded-lg flex items-center justify-center text-blue-600 hover:bg-blue-50 transition-colors"><Edit className="h-3.5 w-3.5" /></button>
                  <button onClick={() => { setRestockProduct(product); setRestockQty("") }} className="h-7 w-7 rounded-lg flex items-center justify-center text-green-600 hover:bg-green-50 transition-colors"><RefreshCw className="h-3.5 w-3.5" /></button>
                  <button onClick={() => setSelectedProductForBarcode(product)} className="h-7 w-7 rounded-lg flex items-center justify-center text-gray-600 hover:bg-gray-50 transition-colors"><Barcode className="h-3.5 w-3.5" /></button>
                  <button onClick={() => handleDeleteProduct(product.id!)} className="h-7 w-7 rounded-lg flex items-center justify-center text-red-600 hover:bg-red-50 transition-colors ml-auto"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-border/40 overflow-hidden shadow-sm">
          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50/80">
                <TableHead>Name</TableHead><TableHead>Barcode</TableHead>
                <TableHead>{cfg.stockLabel}</TableHead><TableHead>{cfg.costLabel}</TableHead>
                <TableHead>{cfg.priceLabel}</TableHead><TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map(product => (
                <TableRow key={product.id} className="hover:bg-gray-50/50">
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">{product.name}{getStockBadge(product.stock)}</div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground font-mono">{product.barcode}</TableCell>
                  <TableCell>{product.stock}</TableCell>
                  <TableCell>₱{product.cost}</TableCell>
                  <TableCell>
                    {product.onSale && product.salePrice ? (
                      <div className="flex items-center gap-1">
                        <span className="text-xs line-through text-muted-foreground">₱{product.price}</span>
                        <span className="font-semibold text-red-500">₱{product.salePrice}</span>
                        <span className="text-[9px] font-bold text-white bg-red-500 px-1 rounded-full">SALE</span>
                      </div>
                    ) : <span>₱{product.price}</span>}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1.5">
                      <Button variant="outline" size="sm" className="text-blue-600 rounded-xl h-8" onClick={() => setEditProduct(product)}><Edit className="h-3.5 w-3.5 mr-1" />Edit</Button>
                      <Button variant="outline" size="sm" className="text-green-600 rounded-xl h-8" onClick={() => { setRestockProduct(product); setRestockQty("") }}><RefreshCw className="h-3.5 w-3.5 mr-1" />Restock</Button>
                      <Button variant="outline" size="sm" className="rounded-xl h-8" onClick={() => setSelectedProductForBarcode(product)}><Barcode className="h-3.5 w-3.5 mr-1" />Tag</Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500 rounded-xl" onClick={() => handleDeleteProduct(product.id!)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <PaginationBar total={totalPages} page={currentPage} onChange={handlePageChange} />
      {products.length > 0 && (
        <p className="text-center text-xs text-muted-foreground">
          Showing {Math.min((currentPage-1)*PAGE_SIZE+1, stats.productCount)}–{Math.min(currentPage*PAGE_SIZE, stats.productCount)} of {stats.productCount} products
        </p>
      )}
    </>
  )

  return (
    <MobileAppShell
      title="Inventory"
      subtitle={`${cfg.emoji} ${cfg.itemLabelPlural}`}
      headerAction={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => { setParsedRows([]); setBulkOpen(true) }}
            disabled={!canExport} className={`h-9 rounded-xl ${!canExport ? "opacity-60 cursor-not-allowed" : ""}`}>
            <Upload className="h-4 w-4" />
            <span className="hidden sm:inline ml-1.5">Bulk</span>
            {!canExport && <span className="ml-1 text-[9px] bg-yellow-100 text-yellow-700 px-1 py-0.5 rounded-full font-semibold">GOLD</span>}
          </Button>
          <Button size="sm" className="h-9 rounded-xl bg-indigo-600 hover:bg-indigo-700" onClick={() => setIsAddDialogOpen(true)}>
            <Plus className="h-4 w-4" /><span className="hidden sm:inline ml-1.5">Add</span>
          </Button>
        </div>
      }
    >
      {/* ── MOBILE ── */}
      <div className="md:hidden -mx-4 -mt-4">

        {/* Hero gradient header */}
        <div className="relative px-5 pt-6 pb-5" style={{ background: "linear-gradient(160deg, #3730a3 0%, #4f46e5 40%, #6366f1 100%)" }}>
          <div className="absolute inset-0 opacity-10" style={{ backgroundImage: "radial-gradient(circle at 80% 20%, #fff 0%, transparent 60%)" }} />
          <p className="text-white/50 text-[11px] font-bold uppercase tracking-widest mb-1">Inventory Overview</p>
          <p className="text-white text-[32px] font-black tracking-tight leading-none mb-4">
            ₱{stats.stockValue.toLocaleString("en-PH", { minimumFractionDigits: 0 })}
          </p>
          <p className="text-white/50 text-[11px] -mt-3 mb-4">Total Stock Value</p>
          {loading ? (
            <div className="grid grid-cols-3 gap-2">
              {[1,2,3].map(i => <div key={i} className="h-14 bg-white/10 rounded-2xl animate-pulse" />)}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "Products", value: stats.productCount.toLocaleString() },
                { label: "Items", value: stats.totalItems.toLocaleString() },
                { label: "Alerts", value: (stats.lowStock + stats.outOfStock).toString() },
              ].map(s => (
                <div key={s.label} className="bg-black/10 rounded-2xl px-3 py-2.5 text-center backdrop-blur-sm">
                  <p className="text-[14px] font-black text-white/90">{s.value}</p>
                  <p className="text-white/50 text-[10px] font-semibold mt-0.5">{s.label}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Stat cards */}
        {loading ? (
          <div className="px-4 mt-4"><MobileStatsSkeleton /></div>
        ) : (
          <div className="px-4 mt-4 grid grid-cols-2 gap-3">
            <div className="bg-white rounded-2xl border border-blue-100 p-3 shadow-sm">
              <div className="flex items-center gap-1.5 mb-1.5">
                <div className="p-1.5 bg-blue-500 rounded-xl"><DollarSign className="h-3.5 w-3.5 text-white" /></div>
                <span className="text-[11px] text-muted-foreground font-semibold">Stock Value</span>
              </div>
              <div className="text-[15px] font-black text-blue-600 truncate">₱{stats.stockValue.toLocaleString("en-PH")}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">Based on cost price</div>
            </div>
            <div className="bg-white rounded-2xl border border-green-100 p-3 shadow-sm">
              <div className="flex items-center gap-1.5 mb-1.5">
                <div className="p-1.5 bg-green-500 rounded-xl"><Package className="h-3.5 w-3.5 text-white" /></div>
                <span className="text-[11px] text-muted-foreground font-semibold">Total Items</span>
              </div>
              <div className="text-[15px] font-black text-green-600 truncate">{stats.totalItems.toLocaleString()}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">Units in stock</div>
            </div>
            <div className="bg-white rounded-2xl border border-indigo-100 p-3 shadow-sm">
              <div className="flex items-center gap-1.5 mb-1.5">
                <div className="p-1.5 bg-indigo-500 rounded-xl"><LayoutGrid className="h-3.5 w-3.5 text-white" /></div>
                <span className="text-[11px] text-muted-foreground font-semibold">Products</span>
              </div>
              <div className="text-[15px] font-black text-indigo-600 truncate">{stats.productCount.toLocaleString()}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">{cfg.itemLabelPlural}</div>
            </div>
            <div className="bg-white rounded-2xl border border-orange-100 p-3 shadow-sm">
              <div className="flex items-center gap-1.5 mb-1.5">
                <div className="p-1.5 bg-orange-500 rounded-xl"><AlertTriangle className="h-3.5 w-3.5 text-white" /></div>
                <span className="text-[11px] text-muted-foreground font-semibold">Alerts</span>
              </div>
              <div className="text-[15px] font-black text-orange-600 truncate">{stats.lowStock + stats.outOfStock}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">{stats.lowStock} low · {stats.outOfStock} out</div>
            </div>
          </div>
        )}

        {/* Filter tabs — pill style */}
        <div className="px-4 mt-4">
          <div className="flex gap-2 bg-white rounded-2xl p-1.5 shadow-sm border border-border/20">
            {[
              { val: "products", label: "All" },
              { val: "low-stock", label: "Low" },
              { val: "out-of-stock", label: "Out" },
              { val: "categories", label: "Categories" },
            ].map(t => (
              <button key={t.val} onClick={() => handleTabChange(t.val)}
                className={`flex-1 py-2 rounded-xl text-[11px] font-bold transition-all ${activeTab===t.val ? "bg-indigo-600 text-white shadow-md" : "text-muted-foreground hover:text-foreground"}`}>
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search */}
        {activeTab !== "categories" && (
          <div className="px-4 mt-3 relative">
            <Search className="absolute left-7 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input placeholder="Search products..." value={searchTerm} onChange={e => handleSearchChange(e.target.value)}
              className="pl-9 h-11 rounded-2xl border border-border/60 bg-white/80 shadow-sm" />
          </div>
        )}

        {/* Product grid / categories */}
        <div className="px-4 mt-3 pb-28">
          {activeTab === "categories" ? (
            <div className="bg-white rounded-2xl border border-border/40 shadow-sm p-4">
              <CategoryManager categories={categories} onUpdate={loadCategories} />
            </div>
          ) : loading ? (
            <MobileGridSkeleton />
          ) : (
            <>
              <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-2">
                {activeTab === "products" ? `All ${cfg.itemLabelPlural}` : activeTab === "low-stock" ? "Low Stock" : "Out of Stock"}
              </p>
              <div className="grid grid-cols-2 gap-3">
                {pageChanging
                  ? Array.from({length:6}).map((_,i) => (
                      <div key={i} className="bg-white border rounded-2xl overflow-hidden">
                        <S className="w-full h-28 rounded-none" />
                        <div className="p-3 space-y-2"><S className="w-3/4 h-3.5" /><S className="w-16 h-5" /></div>
                      </div>
                    ))
                  : products.map(product => (
                    <div key={product.id} className="bg-white rounded-2xl border border-border/40 overflow-hidden shadow-sm active:scale-[0.98] transition-transform">
                      <div className="relative h-28 bg-muted">
                        {product.imageUrl
                          ? <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" loading="lazy" decoding="async" />
                          : <DefaultProductImage />}
                        {product.stock === 0 && (
                          <div className="absolute inset-0 bg-background/90 flex items-center justify-center">
                            <span className="text-sm font-bold text-red-600">Out of Stock</span>
                          </div>
                        )}
                        {product.onSale && product.salePrice && product.stock > 0 && (
                          <div className="absolute top-2 left-2 bg-red-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shadow">SALE</div>
                        )}
                        {product.stock > 0 && product.stock <= 5 && (
                          <div className="absolute top-2 right-2 bg-yellow-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full">LOW</div>
                        )}
                      </div>
                      <div className="p-3">
                        <div className="font-semibold text-sm truncate mb-1" title={product.name}>{product.name}</div>
                        {product.onSale && product.salePrice ? (
                          <div className="flex items-center gap-1.5">
                            <span className="text-base font-black text-red-500">₱{product.salePrice}</span>
                            <span className="text-xs line-through text-muted-foreground">₱{product.price}</span>
                          </div>
                        ) : (
                          <div className="text-base font-black text-indigo-600">₱{product.price}</div>
                        )}
                        <div className="text-xs text-muted-foreground mt-0.5">Stock: {product.stock} · Cost: ₱{product.cost}</div>
                        <div className="flex gap-1 mt-2.5">
                          <button onClick={() => setEditProduct(product)} className="h-8 w-8 rounded-xl flex items-center justify-center text-blue-600 hover:bg-blue-50 transition-colors"><Edit className="h-3.5 w-3.5" /></button>
                          <button onClick={() => { setRestockProduct(product); setRestockQty("") }} className="h-8 w-8 rounded-xl flex items-center justify-center text-green-600 hover:bg-green-50 transition-colors"><RefreshCw className="h-3.5 w-3.5" /></button>
                          <button onClick={() => setSelectedProductForBarcode(product)} className="h-8 w-8 rounded-xl flex items-center justify-center text-gray-600 hover:bg-gray-50 transition-colors"><Barcode className="h-3.5 w-3.5" /></button>
                          <button onClick={() => handleDeleteProduct(product.id!)} className="h-8 w-8 rounded-xl flex items-center justify-center text-red-500 hover:bg-red-50 transition-colors ml-auto"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
              <PaginationBar total={totalPages} page={currentPage} onChange={handlePageChange} />
              {products.length > 0 && (
                <p className="text-center text-xs text-muted-foreground pt-1">
                  Showing {Math.min((currentPage-1)*PAGE_SIZE+1, stats.productCount)}–{Math.min(currentPage*PAGE_SIZE, stats.productCount)} of {stats.productCount}
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── DESKTOP ── */}
      <div className="hidden md:block space-y-5">

        {/* Hero banner */}
        <div className="rounded-3xl px-8 py-6 flex items-center justify-between" style={{ background: "linear-gradient(135deg, #3730a3 0%, #4f46e5 50%, #6366f1 100%)" }}>
          <div>
            <p className="text-white/50 text-xs font-bold uppercase tracking-widest mb-1">Total Stock Value</p>
            <p className="text-white text-4xl font-black tracking-tight">₱{stats.stockValue.toLocaleString("en-PH", { minimumFractionDigits: 0 })}</p>
            <p className="text-white/50 text-sm mt-1">{stats.productCount} products · {stats.totalItems} units</p>
          </div>
          <div className="flex items-center gap-3">
            <Button onClick={() => { setParsedRows([]); setBulkOpen(true) }} disabled={!canExport}
              className="h-9 gap-1.5 bg-white/10 border-white/20 text-white hover:bg-white/20 border rounded-xl">
              <Upload className="h-4 w-4" />Bulk Upload
              {!canExport && <span className="text-[9px] bg-yellow-400 text-yellow-900 px-1 py-0.5 rounded-full font-bold ml-1">GOLD</span>}
            </Button>
            <Button onClick={() => setIsAddDialogOpen(true)} className="h-9 gap-1.5 bg-white text-indigo-700 hover:bg-white/90 font-bold rounded-xl">
              <Plus className="h-4 w-4" />Add Product
            </Button>
          </div>
        </div>

        {/* Stat cards */}
        {loading ? <DesktopStatsSkeleton /> : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="bg-white rounded-2xl border border-blue-100 p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 bg-blue-500 rounded-xl"><DollarSign className="h-3.5 w-3.5 text-white" /></div>
                <p className="text-xs font-semibold text-muted-foreground">Stock Value</p>
              </div>
              <div className="text-xl font-black text-blue-600">₱{stats.stockValue.toLocaleString("en-PH")}</div>
              <p className="text-xs text-muted-foreground mt-0.5">Based on {cfg.costLabel.toLowerCase()}</p>
            </div>
            <div className="bg-white rounded-2xl border border-green-100 p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 bg-green-500 rounded-xl"><Package className="h-3.5 w-3.5 text-white" /></div>
                <p className="text-xs font-semibold text-muted-foreground">Total Items</p>
              </div>
              <div className="text-xl font-black text-green-600">{stats.totalItems.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground mt-0.5">{cfg.trackStock ? "Units in stock" : "Active services"}</p>
            </div>
            <div className="bg-white rounded-2xl border border-indigo-100 p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 bg-indigo-500 rounded-xl"><LayoutGrid className="h-3.5 w-3.5 text-white" /></div>
                <p className="text-xs font-semibold text-muted-foreground">Products</p>
              </div>
              <div className="text-xl font-black text-indigo-600">{stats.productCount.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground mt-0.5">{cfg.itemLabelPlural}</p>
            </div>
            <div className="bg-white rounded-2xl border border-orange-100 p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 bg-orange-500 rounded-xl"><AlertTriangle className="h-3.5 w-3.5 text-white" /></div>
                <p className="text-xs font-semibold text-muted-foreground">Stock Alerts</p>
              </div>
              <div className="text-xl font-black text-orange-600">{stats.lowStock + stats.outOfStock}</div>
              <p className="text-xs text-muted-foreground mt-0.5">{stats.lowStock} low · {stats.outOfStock} out of stock</p>
            </div>
          </div>
        )}

        {/* Tabs */}
        {loading ? (
          <div className="space-y-4">
            <div className="flex gap-2">{[1,2,3,4].map(i => <S key={i} className="h-9 w-32 rounded-xl" />)}</div>
            <DesktopGridSkeleton count={PAGE_SIZE} />
          </div>
        ) : (
          <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-5">
            <TabsList className="bg-white border border-border/40 rounded-2xl p-1 shadow-sm h-auto gap-1">
              <TabsTrigger value="products" className="rounded-xl text-sm font-semibold data-[state=active]:bg-indigo-600 data-[state=active]:text-white">All {cfg.itemLabelPlural}</TabsTrigger>
              <TabsTrigger value="low-stock" className="rounded-xl text-sm font-semibold data-[state=active]:bg-yellow-500 data-[state=active]:text-white">Low Stock ({stats.lowStock})</TabsTrigger>
              <TabsTrigger value="out-of-stock" className="rounded-xl text-sm font-semibold data-[state=active]:bg-red-500 data-[state=active]:text-white">Out of Stock ({stats.outOfStock})</TabsTrigger>
              <TabsTrigger value="categories" className="rounded-xl text-sm font-semibold data-[state=active]:bg-gray-700 data-[state=active]:text-white">Categories</TabsTrigger>
            </TabsList>
            <TabsContent value="products" className="space-y-4 mt-0">{renderProductList()}</TabsContent>
            <TabsContent value="low-stock" className="space-y-4 mt-0">{renderProductList()}</TabsContent>
            <TabsContent value="out-of-stock" className="space-y-4 mt-0">{renderProductList()}</TabsContent>
            <TabsContent value="categories" className="mt-0">
              <div className="bg-white rounded-2xl border border-border/40 shadow-sm p-5">
                <CategoryManager categories={categories} onUpdate={loadCategories} />
              </div>
            </TabsContent>
          </Tabs>
        )}
      </div>

      {/* Floating Add Button (Mobile) */}
      <FloatingActionButton icon={<Plus className="h-5 w-5" />} onClick={() => setIsAddDialogOpen(true)} className="z-[55]" pulse />

      {/* ── Dialogs ── */}
      <AddProductDialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen} categories={categories}
        onSuccess={p => {
          setIsAddDialogOpen(false)
          if (p) setProducts(prev => [p, ...prev])
          loadCategories()
          forceProductSync(getStoreId() || "").catch(() => {})
        }} />

      {editProduct && (
        <EditProductDialog product={editProduct} categories={categories} open={!!editProduct}
          onOpenChange={open => !open && setEditProduct(null)}
          onSuccess={p => {
            setEditProduct(null)
            if (p) setProducts(prev => prev.map(x => x.id === p.id ? p : x))
            forceProductSync(getStoreId() || "").catch(() => {})
          }} />
      )}

      {/* Restock Dialog */}
      <Dialog open={!!restockProduct} onOpenChange={open => !open && setRestockProduct(null)}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle>Adjust Stock</DialogTitle>
            <DialogDescription>Add or reduce stock quantity</DialogDescription>
          </DialogHeader>
          {restockProduct && (
            <div className="space-y-4 py-2">
              <div className="bg-indigo-50 rounded-2xl p-3 border border-indigo-100">
                <p className="font-bold text-indigo-900">{restockProduct.name}</p>
                <p className="text-sm text-indigo-600 mt-0.5">Current stock: <span className="font-black">{restockProduct.stock}</span></p>
              </div>
              <div className="space-y-1">
                <Label htmlFor="restock-qty">Adjustment (use negative to reduce)</Label>
                <Input id="restock-qty" type="number" placeholder="e.g. 10 or -3" value={restockQty}
                  onChange={e => setRestockQty(e.target.value)} autoFocus className="rounded-xl" />
              </div>
              {restockQty !== "" && !isNaN(parseInt(restockQty)) && (
                <p className="text-sm bg-gray-50 rounded-xl p-3 border">New stock: <span className="font-black text-indigo-600">{restockProduct.stock + parseInt(restockQty)}</span></p>
              )}
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1 rounded-xl" onClick={() => setRestockProduct(null)}>Cancel</Button>
                <Button className="flex-1 rounded-xl bg-indigo-600 hover:bg-indigo-700" onClick={handleRestock} disabled={restockQty===""||isNaN(parseInt(restockQty))}>Confirm</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Barcode Dialog */}
      <Dialog open={!!selectedProductForBarcode} onOpenChange={open => !open && setSelectedProductForBarcode(null)}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle>Price Tag</DialogTitle>
            <DialogDescription>Supermarket-style barcode sticker</DialogDescription>
          </DialogHeader>
          {selectedProductForBarcode && (
            <div className="space-y-4 py-2">
              <div className="border-2 border-dashed border-indigo-200 rounded-2xl p-4 bg-white text-center space-y-1">
                <p className="text-[10px] font-bold tracking-wide uppercase">{(localStorage.getItem("storeName")||"MY STORE").toUpperCase()}</p>
                <p className="text-[12px] font-semibold truncate">{selectedProductForBarcode.name}</p>
                <img src={getBarcodeUrl(selectedProductForBarcode.barcode)} alt="Barcode" className="mx-auto h-10 object-contain" />
                <p className="text-[10px] font-mono">{selectedProductForBarcode.barcode}</p>
                <p className="text-[14px] font-bold">PRICE: ₱{(selectedProductForBarcode.onSale && selectedProductForBarcode.salePrice ? selectedProductForBarcode.salePrice : selectedProductForBarcode.price).toFixed(2)}</p>
              </div>
              <div className="flex gap-2">
                <Button className="flex-1 rounded-xl" variant="outline" size="sm" onClick={() => printSingleTag(selectedProductForBarcode)}><Printer className="mr-1.5 h-3.5 w-3.5" />Print</Button>
                <Button className="flex-1 rounded-xl" size="sm" onClick={() => downloadBarcode(selectedProductForBarcode)}><Download className="mr-1.5 h-3.5 w-3.5" />Download</Button>
              </div>
              <Button variant="outline" size="sm" className="w-full rounded-xl" onClick={() => { setSelectedProductForBarcode(null); setShowBatchPrint(true) }}>
                <Printer className="mr-1.5 h-3.5 w-3.5" />Print All / By Category
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Batch Print Dialog */}
      <Dialog open={showBatchPrint} onOpenChange={setShowBatchPrint}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle>Batch Print Price Tags</DialogTitle>
            <DialogDescription>Print barcode stickers for multiple products (48mm × 30mm)</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={batchCategory} onValueChange={setBatchCategory}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Products ({products.length})</SelectItem>
                  {[...new Set(products.map(p => p.category))].sort().map(cat => (
                    <SelectItem key={cat} value={cat}>{cat} ({products.filter(p => p.category===cat).length})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-[12px] text-muted-foreground">
              This will print {batchCategory==="all" ? products.length : products.filter(p=>p.category===batchCategory).length} price tag stickers.
            </p>
            <Button className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700" onClick={() => {
              const list = batchCategory==="all" ? products : products.filter(p=>p.category===batchCategory)
              printBatchTags(list); setShowBatchPrint(false)
            }}>
              <Printer className="mr-2 h-4 w-4" />Print {batchCategory==="all" ? products.length : products.filter(p=>p.category===batchCategory).length} Tags
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Bulk Upload Dialog */}
      <Dialog open={bulkOpen} onOpenChange={open => { setBulkOpen(open); if (!open) setParsedRows([]) }}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Upload className="h-5 w-5" />Bulk Upload Products</DialogTitle>
            <DialogDescription>Upload a CSV file to add multiple products at once</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-2xl border bg-indigo-50/50 border-indigo-100 p-4 space-y-2">
              <p className="text-sm font-semibold flex items-center gap-2 text-indigo-900"><FileText className="h-4 w-4" />CSV Format Requirements</p>
              <p className="text-xs text-muted-foreground">Your CSV must have these column headers (in any order):</p>
              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_CSV_HEADERS.map(h => <code key={h} className="text-xs bg-white border border-indigo-200 rounded-lg px-1.5 py-0.5 text-indigo-700">{h}</code>)}
              </div>
              <Button size="sm" variant="outline" onClick={downloadSampleCSV} className="gap-1.5 mt-1 rounded-xl">
                <Download className="h-3.5 w-3.5" />Download Sample CSV
              </Button>
            </div>
            <div className="space-y-1">
              <Label htmlFor="csv-upload">Select CSV File</Label>
              <Input id="csv-upload" type="file" accept=".csv,text/csv" onChange={handleBulkFile} className="cursor-pointer rounded-xl" />
            </div>
            {parsedRows.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">Preview — {parsedRows.length} row{parsedRows.length>1?"s":""} detected</p>
                  <div className="flex gap-2 text-xs">
                    <span className="text-green-600 font-medium">✓ {parsedRows.filter(r=>r.errors.length===0).length} valid</span>
                    {parsedRows.some(r=>r.errors.length>0) && <span className="text-red-600 font-medium">✗ {parsedRows.filter(r=>r.errors.length>0).length} errors</span>}
                  </div>
                </div>
                <div className="border rounded-2xl overflow-auto max-h-72">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-gray-50">
                        <TableHead className="w-10">#</TableHead><TableHead>Name</TableHead><TableHead>Barcode</TableHead>
                        <TableHead>Category</TableHead><TableHead>Cost</TableHead><TableHead>Price</TableHead>
                        <TableHead>Stock</TableHead><TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {parsedRows.map(r => (
                        <TableRow key={r.row} className={r.errors.length>0?"bg-red-50":""}>
                          <TableCell className="text-xs text-muted-foreground">{r.row}</TableCell>
                          <TableCell className="font-medium text-sm">{r.name||<span className="text-red-500 italic">missing</span>}</TableCell>
                          <TableCell className="text-xs">{r.barcode||<span className="text-red-500 italic">missing</span>}</TableCell>
                          <TableCell className="text-xs">{r.category}</TableCell>
                          <TableCell className="text-xs">₱{r.cost}</TableCell>
                          <TableCell className="text-xs">₱{r.price}</TableCell>
                          <TableCell className="text-xs">{r.stock}</TableCell>
                          <TableCell>
                            {r.errors.length===0
                              ? <Badge className="bg-green-100 text-green-700 border-0 text-xs rounded-full"><CheckCircle2 className="h-3 w-3 mr-1" />OK</Badge>
                              : <Badge className="bg-red-100 text-red-700 border-0 text-xs rounded-full" title={r.errors.join(", ")}><XCircleIcon className="h-3 w-3 mr-1" />{r.errors[0]}</Badge>}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" className="rounded-xl" onClick={() => { setBulkOpen(false); setParsedRows([]) }}>Cancel</Button>
            <Button className="rounded-xl bg-indigo-600 hover:bg-indigo-700" onClick={handleBulkUpload}
              disabled={parsedRows.filter(r=>r.errors.length===0).length===0||bulkUploading}>
              {bulkUploading ? "Uploading..." : `Upload ${parsedRows.filter(r=>r.errors.length===0).length} Product${parsedRows.filter(r=>r.errors.length===0).length!==1?"s":""}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </MobileAppShell>
  )
}
