import { prisma } from "@/lib/db/client"

const SESSION_TTL_DAYS = 90  // 90 days — long enough for mobile apps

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
  await prisma.userSession.update({
    where: { token },
    data: { lastSeenAt: new Date(), expiresAt },
  }).catch(() => {}) // ignore if session was already deleted
}

// Returns the full user attached to a valid session, or null
export async function getSessionUser(token: string) {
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
  if (!session || session.expiresAt < new Date() || !session.user.isActive) return null
  return session.user
}
