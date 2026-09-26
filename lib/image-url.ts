/**
 * Normalise a stored imageUrl so it always works regardless of host.
 * Handles:
 *  - http://localhost:3000/api/image/file.jpg  → /api/image/file.jpg
 *  - https://pntos.payroo.xyz/api/image/file.jpg → /api/image/file.jpg
 *  - https://any-host.com/api/image/file.jpg   → /api/image/file.jpg
 *  - /api/image/file.jpg                       → /api/image/file.jpg (unchanged)
 *  - https://external-cdn.com/image.jpg        → unchanged (external image)
 */
export function normaliseImageUrl(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    // Any absolute URL whose path is under /api/image/ → strip origin
    if (parsed.pathname.startsWith("/api/image/")) return parsed.pathname
    // Any absolute URL whose path is under /api/upload/ → strip origin
    if (parsed.pathname.startsWith("/api/upload/")) return parsed.pathname
  } catch {
    // Relative URL — already fine
  }
  return url
}
