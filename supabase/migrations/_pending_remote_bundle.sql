-- Run once in Supabase Dashboard → SQL Editor if `supabase db push` is not available.
-- Safe to re-run (IF NOT EXISTS / IF NOT EXISTS policies may need manual skip if re-applied).

-- 20261226140000_creator_profiles_user_unique.sql
CREATE UNIQUE INDEX IF NOT EXISTS idx_creator_profiles_user_id
  ON creator_profiles (user_id)
  WHERE user_id IS NOT NULL;

-- 20261226160000_kids_corner.sql
CREATE TABLE IF NOT EXISTS kids_submissions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  parent_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  child_first_name TEXT NOT NULL,
  age_band TEXT NOT NULL,
  work_type TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  body TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  video_url TEXT DEFAULT '',
  language TEXT DEFAULT 'en',
  status TEXT DEFAULT 'pending',
  slug TEXT,
  moderation_feedback TEXT DEFAULT '',
  parent_consent_at TIMESTAMPTZ NOT NULL,
  takedown_requested_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kids_submissions_status
  ON kids_submissions (status, published_at DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS idx_kids_submissions_parent
  ON kids_submissions (parent_user_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_kids_submissions_slug
  ON kids_submissions (slug)
  WHERE slug IS NOT NULL AND status = 'published';

ALTER TABLE kids_submissions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'kids_submissions' AND policyname = 'kids_submissions_public_read'
  ) THEN
    CREATE POLICY kids_submissions_public_read ON kids_submissions
      FOR SELECT USING (status = 'published');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'kids_submissions' AND policyname = 'kids_submissions_parent_read'
  ) THEN
    CREATE POLICY kids_submissions_parent_read ON kids_submissions
      FOR SELECT USING (auth.uid() = parent_user_id);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'kids_submissions' AND policyname = 'kids_submissions_parent_insert'
  ) THEN
    CREATE POLICY kids_submissions_parent_insert ON kids_submissions
      FOR INSERT WITH CHECK (auth.uid() = parent_user_id);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'kids_submissions' AND policyname = 'kids_submissions_parent_update'
  ) THEN
    CREATE POLICY kids_submissions_parent_update ON kids_submissions
      FOR UPDATE USING (auth.uid() = parent_user_id) WITH CHECK (auth.uid() = parent_user_id);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'kids_submissions' AND policyname = 'kids_submissions_service'
  ) THEN
    CREATE POLICY kids_submissions_service ON kids_submissions
      FOR ALL USING (auth.role() = 'service_role');
  END IF;
END $$;