ALTER TABLE "expenses"
  ADD COLUMN "date" DATE,
  ADD CONSTRAINT "expenses_date_in_month" CHECK (to_char("date", 'YYYY-MM') = "month");
