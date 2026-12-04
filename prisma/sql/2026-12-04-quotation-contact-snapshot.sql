-- Each order keeps the phone and delivery address it was saved with, so editing a customer later does not rewrite old orders.
ALTER TABLE "Quotation" ADD COLUMN IF NOT EXISTS "customerPhone" TEXT;
ALTER TABLE "Quotation" ADD COLUMN IF NOT EXISTS "customerAddress" TEXT;

-- Backfill existing orders with the customer's current values
UPDATE "Quotation" q
SET "customerPhone" = c."phone", "customerAddress" = c."address"
FROM "Customer" c
WHERE q."customerId" = c."id" AND q."customerPhone" IS NULL AND q."customerAddress" IS NULL;
