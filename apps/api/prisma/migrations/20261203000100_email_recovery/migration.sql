ALTER TABLE "credentials"
  ADD COLUMN "email_verified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "mail_token_hash" CHAR(64),
  ADD COLUMN "mail_token_expires_at" TIMESTAMPTZ(3);

CREATE UNIQUE INDEX "credentials_mail_token_hash_key" ON "credentials" ("mail_token_hash");
