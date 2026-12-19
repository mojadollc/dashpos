-- Phase 2 & 3: Cashier shift tracking + cross-branch login support
-- Run this against your PostgreSQL database.

-- ─── 1. Add mainExternalId to store_users ────────────────────────────────────
ALTER TABLE store_users ADD COLUMN IF NOT EXISTS "mainExternalId" TEXT NOT NULL DEFAULT '';

-- Backfill: for existing users, mainExternalId = externalId (single-store assumption)
UPDATE store_users SET "mainExternalId" = "externalId" WHERE "mainExternalId" = '';

-- ─── 2. Drop old unique constraint and add new one ────────────────────────────
-- Old: unique(externalId, username)
-- New: unique(mainExternalId, username) — one username per HQ group
ALTER TABLE store_users DROP CONSTRAINT IF EXISTS "store_users_externalId_username_key";
ALTER TABLE store_users ADD CONSTRAINT "store_users_mainExternalId_username_key"
  UNIQUE ("mainExternalId", username);

-- Add index on mainExternalId for fast lookups
CREATE INDEX IF NOT EXISTS "store_users_mainExternalId_idx" ON store_users ("mainExternalId");

-- ─── 3. Create cashier_shifts table ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cashier_shifts (
  id               TEXT        NOT NULL DEFAULT gen_random_uuid()::text,
  "userId"         TEXT        NOT NULL,
  "userName"       TEXT        NOT NULL,
  "storeId"        TEXT        NOT NULL,
  "mainStoreId"    TEXT        NOT NULL,
  "loginAt"        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "logoutAt"       TIMESTAMPTZ,
  "durationMinutes" INTEGER,
  "deviceInfo"     TEXT,
  "ipAddress"      TEXT,

  CONSTRAINT cashier_shifts_pkey PRIMARY KEY (id),
  CONSTRAINT cashier_shifts_userId_fkey
    FOREIGN KEY ("userId") REFERENCES store_users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "cashier_shifts_storeId_idx"       ON cashier_shifts ("storeId");
CREATE INDEX IF NOT EXISTS "cashier_shifts_mainStoreId_idx"   ON cashier_shifts ("mainStoreId");
CREATE INDEX IF NOT EXISTS "cashier_shifts_userId_idx"        ON cashier_shifts ("userId");
CREATE INDEX IF NOT EXISTS "cashier_shifts_storeId_loginAt"   ON cashier_shifts ("storeId", "loginAt");
CREATE INDEX IF NOT EXISTS "cashier_shifts_mainStoreId_loginAt" ON cashier_shifts ("mainStoreId", "loginAt");
