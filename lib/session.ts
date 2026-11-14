import { prisma } from "@/lib/db/client"

const SESSION_TTL_DAYS = 30

export async function createSession(userId: string): Promise<string> {
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + SESSION_TTL_DAYS)
  const session = await prisma.userSession.create({
    data: { userId, expiresAt },
  })
  return session.token
}
