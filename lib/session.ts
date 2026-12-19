import { prisma } from "@/lib/db/client"

const SESSION_TTL_DAYS = 180  // 6 months — POS machines stay logged in long-term

export async function createSession(
  userId: string,
  deviceInfo?: string,
  ipAddress?: string,
): Promise<string> {
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + SESSION_TTL_DAYS)
  const session = await prisma.userSession.create({
    data: { userId, expiresAt, deviceInfo: deviceInfo ?? null, ipAddress: ipAddress ?? null },
  })
  return session.token
}

// Sliding window — extend session TTL on each verify so active users never get kicked
export async function touchSession(token: string): Promise<void> {
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + SESSION_TTL_DAYS)
  try {
    await prisma.userSession.update({
      where: { token },
      data: { lastSeenAt: new Date(), expiresAt },
    })
  } catch {
    // Session row missing — ignore, getSessionUser will return null and handle it
  }
}

// Returns the full user attached to a valid session, or null.
// Returns undefined on DB/network error so callers can distinguish
// "invalid session" (null) from "DB unavailable" (undefined).
export async function getSessionUser(token: string): Promise<
  | { id: string; externalId: string; name: string; username: string; role: string; isActive: boolean; allowedFeatures: any; permissions: any; updatedAt: Date }
  | null
  | undefined
> {
  try {
    const session = await prisma.userSession.findUnique({
      where: { token },
      include: {
        user: {
          select: {
            id: true, externalId: true, name: true, username: true,
            role: true, isActive: true, allowedFeatures: true,
            permissions: true, updatedAt: true,
          },
        },
      },
    })
    if (!session) return null
    if (session.expiresAt < new Date()) return null
    if (!session.user.isActive) return null
    return session.user
  } catch {
    // DB unavailable — return undefined so the verify endpoint can respond
    // with a "server error" instead of "invalid session"
    return undefined
  }
}
