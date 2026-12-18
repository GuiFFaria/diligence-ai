import psycopg
from pgvector.psycopg import register_vector

from diligence_ai.config import settings

EMBEDDING_DIM = 768  # nomic-embed-text

SCHEMA = f"""
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS documents (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    source_path TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL,
    ingested_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Rows created before uploads existed were ingested synchronously, so they default to 'ready'.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ready'
    CHECK (status IN ('processing', 'ready', 'failed'));
ALTER TABLE documents ADD COLUMN IF NOT EXISTS error TEXT;

CREATE TABLE IF NOT EXISTS chunks (
    id SERIAL PRIMARY KEY,
    document_id INT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    ordinal INT NOT NULL,
    section TEXT NOT NULL,
    page INT,
    content TEXT NOT NULL,
    embedding vector({EMBEDDING_DIM}) NOT NULL,
    tsv tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED
);

CREATE TABLE IF NOT EXISTS extractions (
    id SERIAL PRIMARY KEY,
    document_id INT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    field TEXT NOT NULL,
    status TEXT NOT NULL,
    payload JSONB NOT NULL,
    review_status TEXT NOT NULL DEFAULT 'needs_review',
    extracted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    review_note TEXT,
    review_history JSONB NOT NULL DEFAULT '[]'::jsonb,
    UNIQUE (document_id, field)
);
ALTER TABLE extractions ADD COLUMN IF NOT EXISTS review_note TEXT;
ALTER TABLE extractions ADD COLUMN IF NOT EXISTS review_history JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS chunks_embedding_idx
    ON chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS chunks_tsv_idx ON chunks USING gin (tsv);
CREATE INDEX IF NOT EXISTS chunks_document_idx ON chunks (document_id);
"""


def init_schema() -> None:
    # The extension must exist before the vector type can be registered.
    with psycopg.connect(settings.database_url, autocommit=True) as conn:
        conn.execute(SCHEMA)


def connect() -> psycopg.Connection:
    conn = psycopg.connect(settings.database_url)
    register_vector(conn)
    return conn
