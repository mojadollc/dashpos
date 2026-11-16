-- Migration: add deviceInfo, ipAddress, lastSeenAt to user_sessions
ALTER TABLE user_sessions
  ADD COLUMN IF NOT EXISTS "deviceInfo" TEXT,
  ADD COLUMN IF NOT EXISTS "ipAddress"  TEXT,
  ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMPTZ NOT NULL DEFAULT now();
