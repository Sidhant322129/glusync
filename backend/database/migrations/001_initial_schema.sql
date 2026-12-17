-- GluSync Initial Database Schema (Phase 2)
-- Note: PostgreSQL INTEGER columns can implicitly round certain numeric casts;
-- Phase 4 API validation must explicitly reject fractional glucose values before SQL execution.

BEGIN;

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_email_unique UNIQUE (email),
  CONSTRAINT users_name_not_empty CHECK (char_length(btrim(name)) > 0),
  CONSTRAINT users_email_normalized CHECK (email = lower(btrim(email)) AND char_length(email) > 0)
);

CREATE TABLE IF NOT EXISTS public.glucose_readings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  reading_date DATE NOT NULL,
  time_slot VARCHAR(30) NOT NULL,
  glucose_value INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT readings_user_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT readings_valid_glucose CHECK (glucose_value BETWEEN 40 AND 600),
  CONSTRAINT readings_valid_slot CHECK (
    time_slot IN ('morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner')
  ),
  CONSTRAINT readings_unique_daily_slot UNIQUE (user_id, reading_date, time_slot)
);

-- Shared trigger function to maintain updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_glucose_readings_updated_at ON public.glucose_readings;
CREATE TRIGGER trg_glucose_readings_updated_at
  BEFORE UPDATE ON public.glucose_readings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Trigger function rejecting future reading dates using Asia/Kolkata (IST) calendar date
CREATE OR REPLACE FUNCTION public.prevent_future_reading_date()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  ist_today DATE;
BEGIN
  ist_today := (NOW() AT TIME ZONE 'Asia/Kolkata')::date;

  IF NEW.reading_date > ist_today THEN
    RAISE EXCEPTION 'Reading date cannot be in the future (Asia/Kolkata)'
      USING ERRCODE = '23514',
            CONSTRAINT = 'readings_no_future_date';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_readings_no_future_date ON public.glucose_readings;
CREATE TRIGGER trg_readings_no_future_date
  BEFORE INSERT OR UPDATE ON public.glucose_readings
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_future_reading_date();

-- Row-Level Security & Least-Privilege Role Revocations
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.glucose_readings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.users FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.glucose_readings FROM PUBLIC, anon, authenticated;

COMMIT;
