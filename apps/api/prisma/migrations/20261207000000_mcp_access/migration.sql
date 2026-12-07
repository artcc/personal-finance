ALTER TABLE "credentials"
  ADD COLUMN "mcp_token_hash" CHAR(64),
  ADD COLUMN "mcp_id" UUID,
  ADD COLUMN "mcp_write" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "mcp_created_at" TIMESTAMPTZ(3),
  ADD COLUMN "mcp_last_used_at" TIMESTAMPTZ(3),
  ADD CONSTRAINT "credentials_mcp_state" CHECK (
    (mcp_token_hash IS NULL AND mcp_id IS NULL AND mcp_created_at IS NULL
      AND mcp_last_used_at IS NULL AND NOT mcp_write)
    OR (mcp_token_hash IS NOT NULL AND mcp_id IS NOT NULL AND mcp_created_at IS NOT NULL)
  );
CREATE UNIQUE INDEX "credentials_mcp_token_hash_key" ON "credentials" ("mcp_token_hash");
