-- Original vs aggregated vs licensed for Google News indexing
ALTER TABLE articles
  ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT 'aggregated'
    CHECK (source_type IN ('original', 'licensed', 'aggregated'));

ALTER TABLE articles
  ADD COLUMN IF NOT EXISTS licence_reference text;

UPDATE articles
SET source_type = 'original'
WHERE source = 'Bharath News Editorial';

CREATE INDEX IF NOT EXISTS articles_source_type_published_idx
  ON articles (source_type, published_at DESC)
  WHERE editorial_status = 'published' OR editorial_status IS NULL;