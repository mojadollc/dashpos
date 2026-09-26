const R2_PUBLIC_URL = (process.env.NEXT_PUBLIC_R2_URL ?? "https://images.payroo.xyz").replace(/\/$/, "")

/**
 * Normalise a stored imageUrl so it always works regardless of host.
 * Handles:
 *  - /api/image/file.jpg                          → https://images.payroo.xyz/file.jpg (R2)
 *  - http://old-host.com/api/image/file.jpg       → https://images.payroo.xyz/file.jpg (R2)
 *  - https://images.payroo.xyz/file.jpg           → unchanged (already R2)
 *  - data:image/jpeg;base64,...                   → unchanged
 *  - https://firebasestorage.googleapis.com/...   → unchanged
 */
export function normaliseImageUrl(url: string | null | undefined): string | null {
  if (!url) return null
  if (url.startsWith("data:")) return url

  try {
    const parsed = new URL(url)
    // Already an R2 URL — return as-is
    if (parsed.hostname === "images.payroo.xyz") return url
    // Old local API image → rewrite to R2
    if (parsed.pathname.startsWith("/api/image/")) {
      const filename = parsed.pathname.replace("/api/image/", "")
      return `${R2_PUBLIC_URL}/${filename}`
    }
  } catch {
    // Relative URL like /api/image/file.jpg
    if (url.startsWith("/api/image/")) {
      const filename = url.replace("/api/image/", "")
      return `${R2_PUBLIC_URL}/${filename}`
    }
  }
  return url
}
