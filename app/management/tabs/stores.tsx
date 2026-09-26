"use client"

import { useState } from "react"
import { Loader2, Package, TrendingUp } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import type { CustomerSubscription, Product, Sale } from "@/lib/firebase/types"

interface Props {
  customers: CustomerSubscription[]
}

export function StoresTab({ customers }: Props) {
  const { toast } = useToast()
  const [selectedStore, setSelectedStore] = useState<string | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [sales, setSales] = useState<Sale[]>([])
  const [loading, setLoading] = useState(false)

  const loadStore = async (storeId: string) => {
    setSelectedStore(storeId)
    setLoading(true)
    try {
      const [pRes, sRes] = await Promise.all([
        fetch(`/api/products?storeId=${storeId}`),
        fetch(`/api/sales?storeId=${storeId}&limit=50`),
      ])
      const [p, s] = await Promise.all([pRes.json(), sRes.json()])
      setProducts(p.data ?? [])
      setSales(s.data ?? [])
    } catch {
      toast({ title: "Failed to load store data", variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }

  const selectedCustomer = customers.find(c => c.externalId === selectedStore)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Store Data Viewer</h2>
          <p className="text-sm text-slate-500">Inspect products and sales for any store</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Select value={selectedStore ?? ""} onValueChange={loadStore}>
          <SelectTrigger className="w-72">
            <SelectValue placeholder="Select a store..." />
          </SelectTrigger>
          <SelectContent>
            {customers.filter(c => c.externalId).map(c => (
              <SelectItem key={c.externalId} value={c.externalId!}>
                {c.storeName} ({c.externalId})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
      </div>

      {!selectedStore && (
        <div className="text-center py-20 text-slate-400">
          <Package className="h-10 w-10 mx-auto mb-3 opacity-40" />
          <p>Select a store to view its data</p>
        </div>
      )}

      {selectedStore && !loading && (
        <>
          {/* Summary */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "Products", value: products.length },
              { label: "Sales", value: sales.length },
              { label: "Revenue", value: `₱${sales.reduce((s, x) => s + x.total, 0).toLocaleString()}` },
              { label: "Inventory Value", value: `₱${products.reduce((s, p) => s + (p.price * p.stock), 0).toLocaleString()}` },
            ].map(s => (
              <Card key={s.label}>
                <CardContent className="p-5">
                  <p className="text-2xl font-bold text-slate-900">{s.value}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{s.label}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {/* Products */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                  <Package className="h-4 w-4" /> Products ({products.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-1.5 max-h-72 overflow-y-auto">
                  {products.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-4">No products</p>
                  ) : (
                    products.slice(0, 30).map(p => (
                      <div key={p.id} className="flex justify-between text-sm border-b pb-1.5 last:border-0">
                        <span className="truncate mr-2 text-slate-700">{p.name}</span>
                        <span className="text-slate-500 shrink-0">₱{p.price} · {p.stock} stock</span>
                      </div>
                    ))
                  )}
                  {products.length > 30 && <p className="text-xs text-slate-400">+{products.length - 30} more</p>}
                </div>
              </CardContent>
            </Card>

            {/* Sales */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" /> Recent Sales ({sales.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-1.5 max-h-72 overflow-y-auto">
                  {sales.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-4">No sales</p>
                  ) : (
                    sales.slice(0, 30).map(s => (
                      <div key={s.id} className="flex justify-between text-sm border-b pb-1.5 last:border-0">
                        <span className="text-slate-500">{s.items.length} item{s.items.length > 1 ? "s" : ""}</span>
                        <span className="font-medium text-slate-900">₱{s.total.toLocaleString()}</span>
                      </div>
                    ))
                  )}
                  {sales.length > 30 && <p className="text-xs text-slate-400">+{sales.length - 30} more</p>}
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
