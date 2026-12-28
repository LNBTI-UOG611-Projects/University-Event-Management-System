-- =====================================================================
-- CAMPUSPULSE BRANDING MIGRATION (Club Logo Persistence)
-- Safe & idempotent: run once in Supabase SQL Editor if upgrading an
-- existing database created before `clubs.logo_url` was added.
-- =====================================================================

ALTER TABLE public.clubs ADD COLUMN IF NOT EXISTS logo_url TEXT;
