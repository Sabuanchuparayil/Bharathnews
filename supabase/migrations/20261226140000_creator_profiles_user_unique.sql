-- One public creator profile per account.
CREATE UNIQUE INDEX IF NOT EXISTS idx_creator_profiles_user_id
  ON creator_profiles (user_id)
  WHERE user_id IS NOT NULL;
