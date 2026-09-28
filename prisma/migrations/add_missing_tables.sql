-- ─────────────────────────────────────────────────────────────────────────────
-- Migration: add audit_logs, store_expenses, cash_registers, cash_movements
-- Run: psql $DATABASE_URL -f prisma/migrations/add_missing_tables.sql
-- ─────────────────────────────────────────────────────────────────────────────

-- Enums
DO $$ BEGIN
  CREATE TYPE "CashMovementType" AS ENUM ('open','close','cash_in','cash_out','sale','refund');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ExpenseCategory" AS ENUM ('supplies','utilities','rent','salaries','marketing','maintenance','miscellaneous');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id          TEXT        PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "storeId"   TEXT        NOT NULL,
  "userId"    TEXT        NOT NULL,
  "userName"  TEXT        NOT NULL DEFAULT '',
  action      TEXT        NOT NULL,
  entity      TEXT        NOT NULL,
  "entityId"  TEXT,
  meta        JSONB,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_store_idx        ON audit_logs ("storeId");
CREATE INDEX IF NOT EXISTS audit_logs_store_action_idx ON audit_logs ("storeId", action);
CREATE INDEX IF NOT EXISTS audit_logs_store_date_idx   ON audit_logs ("storeId", "createdAt");

-- store_expenses
CREATE TABLE IF NOT EXISTS store_expenses (
  id           TEXT              PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "storeId"    TEXT              NOT NULL,
  title        TEXT              NOT NULL,
  amount       DOUBLE PRECISION  NOT NULL,
  category     "ExpenseCategory" NOT NULL DEFAULT 'miscellaneous',
  notes        TEXT              NOT NULL DEFAULT '',
  "receiptUrl" TEXT              NOT NULL DEFAULT '',
  "createdBy"  TEXT              NOT NULL DEFAULT '',
  date         TEXT              NOT NULL,
  "createdAt"  TIMESTAMPTZ       NOT NULL DEFAULT now(),
  "updatedAt"  TIMESTAMPTZ       NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS store_expenses_store_idx    ON store_expenses ("storeId");
CREATE INDEX IF NOT EXISTS store_expenses_date_idx     ON store_expenses ("storeId", date);
CREATE INDEX IF NOT EXISTS store_expenses_cat_idx      ON store_expenses ("storeId", category);

-- cash_registers
CREATE TABLE IF NOT EXISTS cash_registers (
  id                TEXT             PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "storeId"         TEXT             NOT NULL UNIQUE,
  "currentBalance"  DOUBLE PRECISION NOT NULL DEFAULT 0,
  "openedAt"        TIMESTAMPTZ,
  "closedAt"        TIMESTAMPTZ,
  "openedBy"        TEXT             NOT NULL DEFAULT '',
  "closedBy"        TEXT             NOT NULL DEFAULT '',
  "isOpen"          BOOLEAN          NOT NULL DEFAULT false,
  "updatedAt"       TIMESTAMPTZ      NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cash_registers_store_idx ON cash_registers ("storeId");

-- cash_movements
CREATE TABLE IF NOT EXISTS cash_movements (
  id            TEXT              PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "storeId"     TEXT              NOT NULL,
  "registerId"  TEXT              NOT NULL REFERENCES cash_registers(id) ON DELETE CASCADE,
  type          "CashMovementType" NOT NULL,
  amount        DOUBLE PRECISION  NOT NULL,
  balance       DOUBLE PRECISION  NOT NULL,
  notes         TEXT              NOT NULL DEFAULT '',
  "referenceId" TEXT,
  "createdBy"   TEXT              NOT NULL DEFAULT '',
  "createdAt"   TIMESTAMPTZ       NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cash_movements_store_idx      ON cash_movements ("storeId");
CREATE INDEX IF NOT EXISTS cash_movements_date_idx       ON cash_movements ("storeId", "createdAt");
CREATE INDEX IF NOT EXISTS cash_movements_register_idx   ON cash_movements ("registerId");
