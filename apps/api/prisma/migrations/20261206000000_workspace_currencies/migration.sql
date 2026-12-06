ALTER TABLE "users"
  DROP CONSTRAINT "users_currency_check",
  ADD CONSTRAINT "users_currency_check" CHECK ("currency" IN ('EUR', 'USD', 'GBP', 'PLN', 'SEK'));
