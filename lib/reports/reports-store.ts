/**
 * Reports Store — always reads from the database via API.
 * No IDB. No stale cache served as source of truth.
 * Memory state is only used to deduplicate concurrent in-flight requests.
 */

import { getStoreId } from "@/lib/store-id"
import { toPHDateString } from "@/lib/ph-time"
import type { Sale, EWalletTransaction } from "@/lib/firebase/types"

export interface ReportsData {
  sales: Sale[]
  ewallet: EWalletTransaction[]
  bills: any[]
  fetchedAt: number
  storeId: string
}

// In-flight deduplication only — never used as a cache to serve stale data
let fetchPromise: Promise<ReportsData> | null = null
let fetchPromiseKey = ""

const subscribers = new Set<() => void>()

function rangeKey(storeId: string, dateRange?: { from: Date; to: Date }): string {
  if (!dateRange) return `${storeId}_default`
  return `${storeId}_${toPHDateString(dateRange.from)}_${toPHDateString(dateRange.to)}`
}

export function subscribeReports(fn: () => void): () => void {
  subscribers.add(fn)
  return () => subscribers.delete(fn)
}

// Always fetches fresh from the database — no cache layer
export async function loadReports(
  storeId: string,
  dateRange?: { from: Date; to: Date }
): Promise<ReportsData> {
  const key = rangeKey(storeId, dateRange)

  // Deduplicate: if the exact same request is already in-flight, reuse it
  if (fetchPromise && fetchPromiseKey === key) return fetchPromise

  fetchPromiseKey = key
  fetchPromise = fetchFromDB(storeId, dateRange).finally(() => {
    fetchPromise = null
    fetchPromiseKey = ""
  })
  return fetchPromise
}

async function fetchFromDB(
  storeId: string,
  dateRange?: { from: Date; to: Date }
): Promise<ReportsData> {
  const params = new URLSearchParams({ storeId })
  if (dateRange?.from) params.set("from", toPHDateString(dateRange.from))
  if (dateRange?.to) params.set("to", toPHDateString(dateRange.to))

  const [salesRes, ewalletRes, billsRes] = await Promise.allSettled([
    fetch(`/api/sales?${params}`, { cache: "no-store" }).then(r => r.json()),
    fetch(`/api/ewallet-transactions?${params}`, { cache: "no-store" }).then(r => r.json()),
    fetch(`/api/bill-payments?${params}`, { cache: "no-store" }).then(r => r.json()),
  ])

  const data: ReportsData = {
    sales:   salesRes.status   === "fulfilled" ? (salesRes.value.data   ?? []) : [],
    ewallet: ewalletRes.status === "fulfilled" ? (ewalletRes.value.data ?? []) : [],
    bills:   billsRes.status   === "fulfilled" ? (billsRes.value.data   ?? []) : [],
    fetchedAt: Date.now(),
    storeId,
  }

  subscribers.forEach(fn => fn())
  return data
}

// Called after a sale completes — cancels any in-flight request so the next
// loadReports call goes straight to the DB with fresh data
export function invalidateReports() {
  fetchPromise = null
  fetchPromiseKey = ""
}

// Kept for backward compatibility — no-op since we no longer use memory cache
export function getMemReports(): ReportsData | null {
  return null
}

// Kept for backward compatibility
export async function preloadFromIDB(_storeId: string): Promise<void> {}
