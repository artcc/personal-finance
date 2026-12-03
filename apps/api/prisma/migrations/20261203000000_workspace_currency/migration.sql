BEGIN;

ALTER TABLE "users" ADD COLUMN "currency" CHAR(3) NOT NULL DEFAULT 'EUR'
  CHECK ("currency" IN ('EUR', 'USD'));
CREATE UNIQUE INDEX "users_id_currency_key" ON "users" ("id", "currency");
ALTER TABLE "accounts" DROP CONSTRAINT "accounts_currency_check",
  DROP CONSTRAINT "accounts_user_id_fkey",
  ADD CONSTRAINT "accounts_user_id_currency_fkey"
  FOREIGN KEY ("user_id", "currency") REFERENCES "users" ("id", "currency")
  ON DELETE CASCADE ON UPDATE RESTRICT;

COMMIT;
