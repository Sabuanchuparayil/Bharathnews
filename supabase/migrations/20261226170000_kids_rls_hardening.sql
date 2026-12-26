-- Harden Kids Corner RLS (apply on DBs that already ran 20261226160000).

DROP POLICY IF EXISTS kids_submissions_parent_update ON kids_submissions;
DROP POLICY IF EXISTS kids_submissions_parent_insert ON kids_submissions;
DROP POLICY IF EXISTS kids_submissions_public_read ON kids_submissions;

CREATE POLICY kids_submissions_public_read ON kids_submissions
  FOR SELECT
  USING (status = 'published' AND takedown_requested_at IS NULL);

CREATE POLICY kids_submissions_parent_insert ON kids_submissions
  FOR INSERT
  WITH CHECK (
    auth.uid() = parent_user_id
    AND status = 'pending'
    AND slug IS NULL
    AND published_at IS NULL
  );