CREATE TABLE "expenses" (
  "id" UUID PRIMARY KEY,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "month" CHAR(7) NOT NULL CHECK ("month" ~ '^(19[0-9]{2}|[2-9][0-9]{3})-(0[1-9]|1[0-2])$'),
  "name" VARCHAR(120) NOT NULL CHECK (length(trim("name")) > 0),
  "category" VARCHAR(32) NOT NULL CHECK ("category" IN (
    'clothing', 'school', 'fuel', 'gifts', 'groceries', 'health', 'housing', 'leisure',
    'other', 'personalCare', 'pets', 'restaurants', 'transport', 'travel', 'vehicleMaintenance'
  )),
  "amount_cents" BIGINT NOT NULL CHECK ("amount_cents" BETWEEN 1 AND 999999999999999),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0)
);
CREATE INDEX "expenses_user_id_month_name_id_idx" ON "expenses"("user_id", "month", "name", "id");
