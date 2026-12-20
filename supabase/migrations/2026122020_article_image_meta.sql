ALTER TABLE articles
  ADD COLUMN IF NOT EXISTS image_alt text,
  ADD COLUMN IF NOT EXISTS image_caption text,
  ADD COLUMN IF NOT EXISTS image_source_url text,
  ADD COLUMN IF NOT EXISTS image_licence text,
  ADD COLUMN IF NOT EXISTS image_kind text CHECK (image_kind IS NULL OR image_kind IN ('file_photo', 'illustrative')),
  ADD COLUMN IF NOT EXISTS corrected_at timestamptz;