-- Reference schema for dsh-memory-pgvector.
-- Run as a role allowed to create extensions and tables, then grant the
-- application role SELECT/INSERT/DELETE on the table. Change vector(1024) and
-- the plugin's `dimensions` together to match the embedding model.
--
-- The plugin sets dsh.tenant_id and dsh.user_id transaction-locally for every
-- operation. Enabling RLS below makes those settings mandatory for this table,
-- so a query that omits either predicate returns no rows instead of leaking.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS dsh_memories (
  id uuid PRIMARY KEY,
  tenant_id text NOT NULL,
  user_id text NOT NULL,
  content text NOT NULL,
  embedding vector(1024) NOT NULL,
  tags text[] NOT NULL DEFAULT '{}',
  source text,
  session_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dsh_memories_scope_nonempty CHECK (length(tenant_id) > 0 AND length(user_id) > 0),
  CONSTRAINT dsh_memories_content_nonempty CHECK (length(content) > 0)
);

-- Scope-first index for the predicate every query uses.
CREATE INDEX IF NOT EXISTS dsh_memories_scope_created_idx
  ON dsh_memories (tenant_id, user_id, created_at DESC);

-- HNSW gives good recall without a training step. pgvector supports vector
-- indexes up to 2000 dimensions; above that, drop this index and accept a scan.
CREATE INDEX IF NOT EXISTS dsh_memories_embedding_idx
  ON dsh_memories USING hnsw (embedding vector_cosine_ops);

-- Optional defense in depth. FORCE also applies to the table owner, so
-- migrations must run with RLS disabled or with both settings present.
ALTER TABLE dsh_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE dsh_memories FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS dsh_memories_scope ON dsh_memories;
CREATE POLICY dsh_memories_scope ON dsh_memories
  USING (
    tenant_id = current_setting('dsh.tenant_id', true)
    AND user_id = current_setting('dsh.user_id', true)
  )
  WITH CHECK (
    tenant_id = current_setting('dsh.tenant_id', true)
    AND user_id = current_setting('dsh.user_id', true)
  );
