-- 20261204000001_extensions_and_enums.sql
-- Eklentiler, gizli şema ve alan enum tipleri (idempotent)

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS private.app_secrets (
  key text PRIMARY KEY,
  secret_sha256 text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON TABLE private.app_secrets FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'account_type' AND n.nspname = 'public') THEN
    CREATE TYPE public.account_type AS ENUM ('cash', 'bank_account', 'debit_card', 'credit_card', 'other');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'transaction_type' AND n.nspname = 'public') THEN
    CREATE TYPE public.transaction_type AS ENUM ('income', 'expense');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'recurring_frequency' AND n.nspname = 'public') THEN
    CREATE TYPE public.recurring_frequency AS ENUM ('daily', 'weekly', 'monthly', 'yearly');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'theme_preference' AND n.nspname = 'public') THEN
    CREATE TYPE public.theme_preference AS ENUM ('light', 'dark', 'system');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'notification_type' AND n.nspname = 'public') THEN
    CREATE TYPE public.notification_type AS ENUM ('budget_warning', 'budget_exceeded', 'upcoming_payment', 'recurring_created', 'system');
  END IF;
END
$$;
