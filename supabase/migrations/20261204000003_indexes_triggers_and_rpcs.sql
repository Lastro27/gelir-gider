-- 20261204000003_indexes_triggers_and_rpcs.sql
-- Performans indeksleri, sahiplik ve denetim trigger'ları, atomik RPC fonksiyonları

-- Foreign key & query performance indexes
CREATE INDEX IF NOT EXISTS accounts_user_active_idx ON public.accounts (user_id, deleted_at, is_active);
CREATE INDEX IF NOT EXISTS categories_user_idx ON public.categories (user_id, type);

CREATE INDEX IF NOT EXISTS recurring_rules_user_idx ON public.recurring_rules (user_id, deleted_at, is_active, next_run_date);
CREATE INDEX IF NOT EXISTS recurring_rules_account_idx ON public.recurring_rules (account_id);
CREATE INDEX IF NOT EXISTS recurring_rules_category_idx ON public.recurring_rules (category_id);

CREATE INDEX IF NOT EXISTS transactions_user_date_idx ON public.transactions (user_id, deleted_at, transaction_date DESC);
CREATE INDEX IF NOT EXISTS transactions_account_idx ON public.transactions (account_id);
CREATE INDEX IF NOT EXISTS transactions_category_idx ON public.transactions (category_id);
CREATE INDEX IF NOT EXISTS transactions_recurring_rule_idx ON public.transactions (recurring_rule_id);
CREATE INDEX IF NOT EXISTS transactions_search_trgm_idx ON public.transactions USING gin (
  (coalesce(recipient_name, '') || ' ' || coalesce(description, '') || ' ' || coalesce(notes, '')) extensions.gin_trgm_ops
);

CREATE INDEX IF NOT EXISTS transfers_user_date_idx ON public.transfers (user_id, deleted_at, transfer_date DESC);
CREATE INDEX IF NOT EXISTS transfers_from_account_idx ON public.transfers (from_account_id);
CREATE INDEX IF NOT EXISTS transfers_to_account_idx ON public.transfers (to_account_id);

CREATE INDEX IF NOT EXISTS transaction_tags_user_idx ON public.transaction_tags (user_id);
CREATE INDEX IF NOT EXISTS transaction_tags_tag_idx ON public.transaction_tags (tag_id);

CREATE INDEX IF NOT EXISTS budgets_user_idx ON public.budgets (user_id, deleted_at, is_active);
CREATE INDEX IF NOT EXISTS budgets_category_idx ON public.budgets (category_id);

CREATE INDEX IF NOT EXISTS activity_logs_user_created_idx ON public.activity_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_user_unread_idx ON public.notifications (user_id, is_read, created_at DESC);

-- Generic updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_accounts_updated_at ON public.accounts;
CREATE TRIGGER trg_accounts_updated_at BEFORE UPDATE ON public.accounts
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_recurring_rules_updated_at ON public.recurring_rules;
CREATE TRIGGER trg_recurring_rules_updated_at BEFORE UPDATE ON public.recurring_rules
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_transactions_updated_at ON public.transactions;
CREATE TRIGGER trg_transactions_updated_at BEFORE UPDATE ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_transfers_updated_at ON public.transfers;
CREATE TRIGGER trg_transfers_updated_at BEFORE UPDATE ON public.transfers
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_budgets_updated_at ON public.budgets;
CREATE TRIGGER trg_budgets_updated_at BEFORE UPDATE ON public.budgets
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create profile when a new user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    nullif(trim(coalesce(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', '')), ''),
    nullif(trim(coalesce(NEW.raw_user_meta_data ->> 'avatar_url', '')), '')
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      full_name = coalesce(public.profiles.full_name, EXCLUDED.full_name),
      avatar_url = coalesce(public.profiles.avatar_url, EXCLUDED.avatar_url);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Cross-tenant ownership validation triggers
CREATE OR REPLACE FUNCTION public.validate_transaction_ownership()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_account_currency text;
  v_category_type public.transaction_type;
BEGIN
  SELECT currency INTO v_account_currency
  FROM public.accounts
  WHERE id = NEW.account_id
    AND user_id = NEW.user_id
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_ACCOUNT_OWNERSHIP';
  END IF;

  SELECT type INTO v_category_type
  FROM public.categories
  WHERE id = NEW.category_id
    AND (is_system = true OR user_id = NEW.user_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_CATEGORY_OWNERSHIP';
  END IF;

  IF v_category_type <> NEW.type THEN
    RAISE EXCEPTION 'CATEGORY_TYPE_MISMATCH';
  END IF;

  NEW.currency := v_account_currency;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_transaction_ownership ON public.transactions;
CREATE TRIGGER trg_validate_transaction_ownership
BEFORE INSERT OR UPDATE ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.validate_transaction_ownership();

CREATE OR REPLACE FUNCTION public.validate_transfer_ownership()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_from_currency text;
  v_to_currency text;
BEGIN
  SELECT currency INTO v_from_currency
  FROM public.accounts
  WHERE id = NEW.from_account_id
    AND user_id = NEW.user_id
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_SOURCE_ACCOUNT';
  END IF;

  SELECT currency INTO v_to_currency
  FROM public.accounts
  WHERE id = NEW.to_account_id
    AND user_id = NEW.user_id
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_TARGET_ACCOUNT';
  END IF;

  IF v_from_currency <> v_to_currency THEN
    RAISE EXCEPTION 'CURRENCY_MISMATCH';
  END IF;

  NEW.currency := v_from_currency;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_transfer_ownership ON public.transfers;
CREATE TRIGGER trg_validate_transfer_ownership
BEFORE INSERT OR UPDATE ON public.transfers
FOR EACH ROW EXECUTE FUNCTION public.validate_transfer_ownership();

CREATE OR REPLACE FUNCTION public.validate_recurring_ownership()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_account_currency text;
  v_category_type public.transaction_type;
BEGIN
  SELECT currency INTO v_account_currency
  FROM public.accounts
  WHERE id = NEW.account_id
    AND user_id = NEW.user_id
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_ACCOUNT_OWNERSHIP';
  END IF;

  SELECT type INTO v_category_type
  FROM public.categories
  WHERE id = NEW.category_id
    AND (is_system = true OR user_id = NEW.user_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_CATEGORY_OWNERSHIP';
  END IF;

  IF v_category_type <> NEW.type THEN
    RAISE EXCEPTION 'CATEGORY_TYPE_MISMATCH';
  END IF;

  NEW.currency := v_account_currency;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_recurring_ownership ON public.recurring_rules;
CREATE TRIGGER trg_validate_recurring_ownership
BEFORE INSERT OR UPDATE ON public.recurring_rules
FOR EACH ROW EXECUTE FUNCTION public.validate_recurring_ownership();

CREATE OR REPLACE FUNCTION public.validate_budget_ownership()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_category_type public.transaction_type;
BEGIN
  SELECT type INTO v_category_type
  FROM public.categories
  WHERE id = NEW.category_id
    AND (is_system = true OR user_id = NEW.user_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_CATEGORY_OWNERSHIP';
  END IF;

  IF v_category_type <> 'expense' THEN
    RAISE EXCEPTION 'BUDGET_REQUIRES_EXPENSE_CATEGORY';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_budget_ownership ON public.budgets;
CREATE TRIGGER trg_validate_budget_ownership
BEFORE INSERT OR UPDATE ON public.budgets
FOR EACH ROW EXECUTE FUNCTION public.validate_budget_ownership();

CREATE OR REPLACE FUNCTION public.validate_transaction_tag_ownership()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.transactions
    WHERE id = NEW.transaction_id AND user_id = NEW.user_id AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'INVALID_TRANSACTION_OWNERSHIP';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.tags
    WHERE id = NEW.tag_id AND user_id = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'INVALID_TAG_OWNERSHIP';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_transaction_tag_ownership ON public.transaction_tags;
CREATE TRIGGER trg_validate_transaction_tag_ownership
BEFORE INSERT OR UPDATE ON public.transaction_tags
FOR EACH ROW EXECUTE FUNCTION public.validate_transaction_tag_ownership();

-- Immutable activity_logs protection (allows user cascade deletion only)
CREATE OR REPLACE FUNCTION public.prevent_activity_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('app.allow_user_cascade_delete', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'ACTIVITY_LOGS_ARE_IMMUTABLE';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_activity_log_mutation ON public.activity_logs;
CREATE TRIGGER trg_prevent_activity_log_mutation
BEFORE UPDATE OR DELETE ON public.activity_logs
FOR EACH ROW EXECUTE FUNCTION public.prevent_activity_log_mutation();

-- Automatic audit logging trigger
CREATE OR REPLACE FUNCTION public.audit_entity_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_action text;
  v_before jsonb;
  v_after jsonb;
  v_user_id uuid;
  v_entity_id uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'create';
    v_before := NULL;
    v_after := to_jsonb(NEW);
    v_user_id := NEW.user_id;
    v_entity_id := NEW.id;
  ELSIF TG_OP = 'UPDATE' THEN
    v_before := to_jsonb(OLD);
    v_after := to_jsonb(NEW);
    v_user_id := NEW.user_id;
    v_entity_id := NEW.id;
    IF (v_before ->> 'deleted_at') IS NULL AND (v_after ->> 'deleted_at') IS NOT NULL THEN
      v_action := 'soft_delete';
    ELSE
      v_action := 'update';
    END IF;
  ELSE
    RETURN NULL;
  END IF;

  INSERT INTO public.activity_logs (user_id, entity_type, entity_id, action, before_data, after_data)
  VALUES (v_user_id, TG_TABLE_NAME, v_entity_id, v_action, v_before, v_after);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_accounts ON public.accounts;
CREATE TRIGGER trg_audit_accounts AFTER INSERT OR UPDATE ON public.accounts
FOR EACH ROW EXECUTE FUNCTION public.audit_entity_change();

DROP TRIGGER IF EXISTS trg_audit_transactions ON public.transactions;
CREATE TRIGGER trg_audit_transactions AFTER INSERT OR UPDATE ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.audit_entity_change();

DROP TRIGGER IF EXISTS trg_audit_transfers ON public.transfers;
CREATE TRIGGER trg_audit_transfers AFTER INSERT OR UPDATE ON public.transfers
FOR EACH ROW EXECUTE FUNCTION public.audit_entity_change();

DROP TRIGGER IF EXISTS trg_audit_budgets ON public.budgets;
CREATE TRIGGER trg_audit_budgets AFTER INSERT OR UPDATE ON public.budgets
FOR EACH ROW EXECUTE FUNCTION public.audit_entity_change();

DROP TRIGGER IF EXISTS trg_audit_recurring_rules ON public.recurring_rules;
CREATE TRIGGER trg_audit_recurring_rules AFTER INSERT OR UPDATE ON public.recurring_rules
FOR EACH ROW EXECUTE FUNCTION public.audit_entity_change();

-- Helper: advance next_run_date cleanly
CREATE OR REPLACE FUNCTION public.advance_next_run_date(p_current date, p_frequency public.recurring_frequency)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
BEGIN
  CASE p_frequency
    WHEN 'daily' THEN RETURN (p_current + interval '1 day')::date;
    WHEN 'weekly' THEN RETURN (p_current + interval '7 days')::date;
    WHEN 'monthly' THEN RETURN (p_current + interval '1 month')::date;
    WHEN 'yearly' THEN RETURN (p_current + interval '1 year')::date;
  END CASE;
END;
$$;

-- Atomic transfer RPC (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION public.execute_transfer(
  p_from_account_id uuid,
  p_to_account_id uuid,
  p_amount numeric,
  p_transfer_date timestamptz DEFAULT now(),
  p_description text DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_existing_id uuid;
  v_from_currency text;
  v_to_currency text;
  v_transfer_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT';
  END IF;

  IF p_from_account_id = p_to_account_id THEN
    RAISE EXCEPTION 'SAME_ACCOUNT_TRANSFER';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT id INTO v_existing_id
    FROM public.transfers
    WHERE user_id = v_uid
      AND idempotency_key = p_idempotency_key
      AND deleted_at IS NULL;

    IF FOUND THEN
      RETURN v_existing_id;
    END IF;
  END IF;

  SELECT currency INTO v_from_currency
  FROM public.accounts
  WHERE id = p_from_account_id
    AND user_id = v_uid
    AND deleted_at IS NULL
    AND is_active = true
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SOURCE_ACCOUNT_NOT_FOUND';
  END IF;

  SELECT currency INTO v_to_currency
  FROM public.accounts
  WHERE id = p_to_account_id
    AND user_id = v_uid
    AND deleted_at IS NULL
    AND is_active = true
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TARGET_ACCOUNT_NOT_FOUND';
  END IF;

  IF v_from_currency <> v_to_currency THEN
    RAISE EXCEPTION 'CURRENCY_MISMATCH';
  END IF;

  INSERT INTO public.transfers (
    user_id, from_account_id, to_account_id, amount, currency,
    transfer_date, description, notes, idempotency_key
  )
  VALUES (
    v_uid, p_from_account_id, p_to_account_id, round(p_amount, 2), v_from_currency,
    coalesce(p_transfer_date, now()), nullif(trim(coalesce(p_description, '')), ''),
    nullif(trim(coalesce(p_notes, '')), ''), p_idempotency_key
  )
  RETURNING id INTO v_transfer_id;

  RETURN v_transfer_id;
END;
$$;

-- Single-source account summaries RPC (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION public.get_account_summaries()
RETURNS TABLE (
  id uuid,
  name text,
  account_type public.account_type,
  bank_name text,
  currency text,
  opening_balance numeric(14,2),
  opening_balance_date date,
  color text,
  icon text,
  is_active boolean,
  income_total numeric(14,2),
  expense_total numeric(14,2),
  transfer_in_total numeric(14,2),
  transfer_out_total numeric(14,2),
  current_balance numeric(14,2),
  credit_card_debt numeric(14,2)
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH tx_agg AS (
    SELECT
      t.account_id,
      coalesce(sum(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0)::numeric(14,2) AS income_total,
      coalesce(sum(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0)::numeric(14,2) AS expense_total
    FROM public.transactions t
    WHERE t.user_id = (SELECT auth.uid())
      AND t.deleted_at IS NULL
    GROUP BY t.account_id
  ),
  tr_in AS (
    SELECT
      tr.to_account_id AS account_id,
      coalesce(sum(tr.amount), 0)::numeric(14,2) AS transfer_in_total
    FROM public.transfers tr
    WHERE tr.user_id = (SELECT auth.uid())
      AND tr.deleted_at IS NULL
    GROUP BY tr.to_account_id
  ),
  tr_out AS (
    SELECT
      tr.from_account_id AS account_id,
      coalesce(sum(tr.amount), 0)::numeric(14,2) AS transfer_out_total
    FROM public.transfers tr
    WHERE tr.user_id = (SELECT auth.uid())
      AND tr.deleted_at IS NULL
    GROUP BY tr.from_account_id
  )
  SELECT
    a.id,
    a.name,
    a.account_type,
    a.bank_name,
    a.currency,
    a.opening_balance,
    a.opening_balance_date,
    a.color,
    a.icon,
    a.is_active,
    coalesce(tx.income_total, 0)::numeric(14,2) AS income_total,
    coalesce(tx.expense_total, 0)::numeric(14,2) AS expense_total,
    coalesce(ti.transfer_in_total, 0)::numeric(14,2) AS transfer_in_total,
    coalesce(to_agg.transfer_out_total, 0)::numeric(14,2) AS transfer_out_total,
    (
      a.opening_balance
      + coalesce(tx.income_total, 0)
      - coalesce(tx.expense_total, 0)
      + coalesce(ti.transfer_in_total, 0)
      - coalesce(to_agg.transfer_out_total, 0)
    )::numeric(14,2) AS current_balance,
    CASE
      WHEN a.account_type = 'credit_card' AND (
        a.opening_balance
        + coalesce(tx.income_total, 0)
        - coalesce(tx.expense_total, 0)
        + coalesce(ti.transfer_in_total, 0)
        - coalesce(to_agg.transfer_out_total, 0)
      ) < 0
      THEN -(
        a.opening_balance
        + coalesce(tx.income_total, 0)
        - coalesce(tx.expense_total, 0)
        + coalesce(ti.transfer_in_total, 0)
        - coalesce(to_agg.transfer_out_total, 0)
      )::numeric(14,2)
      ELSE 0::numeric(14,2)
    END AS credit_card_debt
  FROM public.accounts a
  LEFT JOIN tx_agg tx ON tx.account_id = a.id
  LEFT JOIN tr_in ti ON ti.account_id = a.id
  LEFT JOIN tr_out to_agg ON to_agg.account_id = a.id
  WHERE a.user_id = (SELECT auth.uid())
    AND a.deleted_at IS NULL
  ORDER BY a.created_at ASC;
$$;

-- User-scoped recurring processor (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION public.process_user_due_recurring(p_as_of_date date DEFAULT CURRENT_DATE)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rule RECORD;
  v_due date;
  v_created integer := 0;
  v_inserted_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  FOR v_rule IN
    SELECT *
    FROM public.recurring_rules
    WHERE user_id = v_uid
      AND deleted_at IS NULL
      AND is_active = true
      AND next_run_date <= p_as_of_date
      AND (end_date IS NULL OR next_run_date <= end_date)
    FOR UPDATE
  LOOP
    v_due := v_rule.next_run_date;

    WHILE v_due <= p_as_of_date AND (v_rule.end_date IS NULL OR v_due <= v_rule.end_date) LOOP
      v_inserted_id := NULL;
      INSERT INTO public.transactions (
        user_id, account_id, category_id, type, amount, currency,
        transaction_date, recipient_name, payment_method, description,
        recurring_rule_id, occurrence_key, scheduled_for
      )
      VALUES (
        v_rule.user_id,
        v_rule.account_id,
        v_rule.category_id,
        v_rule.type,
        v_rule.amount,
        v_rule.currency,
        (v_due::timestamp AT TIME ZONE 'Europe/Istanbul'),
        v_rule.recipient_name,
        v_rule.payment_method,
        coalesce(v_rule.description, 'Tekrarlayan işlem'),
        v_rule.id,
        to_char(v_due, 'YYYY-MM-DD'),
        v_due
      )
      ON CONFLICT (recurring_rule_id, occurrence_key) DO NOTHING
      RETURNING id INTO v_inserted_id;

      IF v_inserted_id IS NOT NULL THEN
        v_created := v_created + 1;
      END IF;

      v_due := public.advance_next_run_date(v_due, v_rule.frequency);
    END LOOP;

    UPDATE public.recurring_rules
    SET next_run_date = v_due,
        is_active = CASE WHEN end_date IS NOT NULL AND v_due > end_date THEN false ELSE is_active END
    WHERE id = v_rule.id;
  END LOOP;

  RETURN v_created;
END;
$$;

-- Cron recurring processor protected by SHA-256 secret hash in private.app_secrets
CREATE OR REPLACE FUNCTION public.run_recurring_cron(p_cron_secret text, p_as_of_date date DEFAULT CURRENT_DATE)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_expected_hash text;
  v_provided_hash text;
  v_rule RECORD;
  v_due date;
  v_created integer := 0;
  v_inserted_id uuid;
BEGIN
  SELECT secret_sha256 INTO v_expected_hash
  FROM private.app_secrets
  WHERE key = 'cron_secret';

  v_provided_hash := encode(extensions.digest(coalesce(p_cron_secret, '')::text, 'sha256'), 'hex');

  IF v_expected_hash IS NULL OR v_provided_hash <> v_expected_hash THEN
    RAISE EXCEPTION 'UNAUTHORIZED_CRON';
  END IF;

  FOR v_rule IN
    SELECT *
    FROM public.recurring_rules
    WHERE deleted_at IS NULL
      AND is_active = true
      AND next_run_date <= p_as_of_date
      AND (end_date IS NULL OR next_run_date <= end_date)
    FOR UPDATE
  LOOP
    v_due := v_rule.next_run_date;

    WHILE v_due <= p_as_of_date AND (v_rule.end_date IS NULL OR v_due <= v_rule.end_date) LOOP
      v_inserted_id := NULL;
      INSERT INTO public.transactions (
        user_id, account_id, category_id, type, amount, currency,
        transaction_date, recipient_name, payment_method, description,
        recurring_rule_id, occurrence_key, scheduled_for
      )
      VALUES (
        v_rule.user_id,
        v_rule.account_id,
        v_rule.category_id,
        v_rule.type,
        v_rule.amount,
        v_rule.currency,
        (v_due::timestamp AT TIME ZONE 'Europe/Istanbul'),
        v_rule.recipient_name,
        v_rule.payment_method,
        coalesce(v_rule.description, 'Tekrarlayan işlem'),
        v_rule.id,
        to_char(v_due, 'YYYY-MM-DD'),
        v_due
      )
      ON CONFLICT (recurring_rule_id, occurrence_key) DO NOTHING
      RETURNING id INTO v_inserted_id;

      IF v_inserted_id IS NOT NULL THEN
        v_created := v_created + 1;
        INSERT INTO public.notifications (user_id, type, title, body, metadata, dedupe_key)
        VALUES (
          v_rule.user_id,
          'recurring_created',
          'Tekrarlayan işlem oluşturuldu',
          coalesce(v_rule.description, 'Planlı işlem') || ' (' || v_rule.amount::text || ' ' || v_rule.currency || ') kaydedildi.',
          jsonb_build_object('transaction_id', v_inserted_id, 'recurring_rule_id', v_rule.id, 'due_date', v_due),
          'rec_' || v_rule.id::text || '_' || to_char(v_due, 'YYYY-MM-DD')
        )
        ON CONFLICT (user_id, dedupe_key) DO NOTHING;
      END IF;

      v_due := public.advance_next_run_date(v_due, v_rule.frequency);
    END LOOP;

    UPDATE public.recurring_rules
    SET next_run_date = v_due,
        is_active = CASE WHEN end_date IS NOT NULL AND v_due > end_date THEN false ELSE is_active END
    WHERE id = v_rule.id;
  END LOOP;

  RETURN v_created;
END;
$$;

-- Secure account & storage deletion RPC for authenticated user
CREATE OR REPLACE FUNCTION public.delete_current_user_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  PERFORM set_config('app.allow_user_cascade_delete', 'on', true);

  DELETE FROM storage.objects
  WHERE bucket_id = 'receipts'
    AND (storage.foldername(name))[1] = v_uid::text;

  DELETE FROM auth.users
  WHERE id = v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_current_user_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_current_user_account() TO authenticated;
REVOKE ALL ON FUNCTION public.audit_entity_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
