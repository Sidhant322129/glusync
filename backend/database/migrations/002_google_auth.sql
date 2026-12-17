-- GluSync Phase 6.1 Migration: Google Identity Authentication Support
-- Non-destructive alteration of public.users to allow Google-only accounts
-- while preserving all existing password accounts, constraints, triggers, and RLS.

BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS google_sub TEXT;

ALTER TABLE public.users
  ALTER COLUMN password_hash DROP NOT NULL;

ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_google_sub_unique;
ALTER TABLE public.users
  ADD CONSTRAINT users_google_sub_unique UNIQUE (google_sub);

ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_google_sub_not_empty;
ALTER TABLE public.users
  ADD CONSTRAINT users_google_sub_not_empty
  CHECK (google_sub IS NULL OR char_length(btrim(google_sub)) > 0);

ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_auth_method_required;
ALTER TABLE public.users
  ADD CONSTRAINT users_auth_method_required
  CHECK (password_hash IS NOT NULL OR google_sub IS NOT NULL);

COMMIT;
