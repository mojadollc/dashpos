CREATE TABLE IF NOT EXISTS "user_sessions" (
  "id"         TEXT NOT NULL,
  "token"      TEXT NOT NULL,
  "userId"     TEXT NOT NULL,
  "deviceInfo" TEXT,
  "ipAddress"  TEXT,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt"  TIMESTAMP(3) NOT NULL,

  CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "store_users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "user_sessions_token_key" ON "user_sessions"("token");
CREATE INDEX IF NOT EXISTS "user_sessions_token_idx" ON "user_sessions"("token");
CREATE INDEX IF NOT EXISTS "user_sessions_userId_idx" ON "user_sessions"("userId");

-- Add missing columns to existing deployments
ALTER TABLE "user_sessions" ADD COLUMN IF NOT EXISTS "deviceInfo" TEXT;
ALTER TABLE "user_sessions" ADD COLUMN IF NOT EXISTS "ipAddress"  TEXT;
ALTER TABLE "user_sessions" ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
