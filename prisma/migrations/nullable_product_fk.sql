-- Migration: nullable_product_fk
-- Makes productId nullable in sale_items and inventory_transactions
-- so sales history survives product deletion/truncation

-- 1. Drop the existing NOT NULL + FK constraints on sale_items.productId
ALTER TABLE sale_items DROP CONSTRAINT IF EXISTS "sale_items_productId_fkey";
ALTER TABLE sale_items ALTER COLUMN "productId" DROP NOT NULL;
ALTER TABLE sale_items ADD CONSTRAINT "sale_items_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES products(id) ON DELETE SET NULL;

-- 2. Drop the existing NOT NULL + FK constraints on inventory_transactions.productId
ALTER TABLE inventory_transactions DROP CONSTRAINT IF EXISTS "inventory_transactions_productId_fkey";
ALTER TABLE inventory_transactions ALTER COLUMN "productId" DROP NOT NULL;
ALTER TABLE inventory_transactions ADD CONSTRAINT "inventory_transactions_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES products(id) ON DELETE SET NULL;
