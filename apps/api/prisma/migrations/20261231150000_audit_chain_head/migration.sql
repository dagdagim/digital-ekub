-- The newest audit hash in one row. Every audit write updates it, so a transaction whose snapshot
-- is older than another audit write (SERIALIZABLE Ekub activation) fails and is retried, instead
-- of chaining onto an old row and forking the chain.
CREATE TABLE "audit_chain_head" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "hash" CHAR(64) NOT NULL,

    CONSTRAINT "audit_chain_head_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "audit_chain_head_one_row" CHECK ("id" = 1)
);

INSERT INTO "audit_chain_head" ("id", "hash")
VALUES (1, COALESCE((SELECT "hash" FROM "audit_logs" ORDER BY "id" DESC LIMIT 1), repeat('0', 64)));
