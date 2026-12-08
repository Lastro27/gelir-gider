-- 20261208000001_shared_household_vault.sql
-- Ortak Aile Kasası (Shared Household Vault): tablolar, yardımcı fonksiyonlar, atomik RPC ve RLS güncellemeleri

-- =====================================================================
-- PART A: Tables, Columns, Indexes, Vault Helper Functions & Invite RPCs
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.household_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'editor' CHECK (role IN ('editor', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT household_members_unique UNIQUE (owner_id, member_id),
  CONSTRAINT household_members_no_self CHECK (owner_id <> member_id)
);

CREATE INDEX IF NOT EXISTS household_members_owner_idx ON public.household_members (owner_id);
CREATE INDEX IF NOT EXISTS household_members_member_idx ON public.household_members (member_id);

CREATE TABLE IF NOT EXISTS public.household_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invite_code text NOT NULL UNIQUE,
  invited_email text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  accepted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  accepted_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS household_invites_owner_idx ON public.household_invites (owner_id);
CREATE INDEX IF NOT EXISTS household_invites_accepted_by_idx ON public.household_invites (accepted_by);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS active_vault_owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS profiles_active_vault_idx ON public.profiles (active_vault_owner_id);

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS created_by_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_by_name text;

CREATE INDEX IF NOT EXISTS transactions_created_by_idx ON public.transactions (created_by_user_id);

ALTER TABLE public.transfers
  ADD COLUMN IF NOT EXISTS created_by_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_by_name text;

CREATE INDEX IF NOT EXISTS transfers_created_by_idx ON public.transfers (created_by_user_id);

-- RLS for household tables
ALTER TABLE public.household_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.household_members FORCE ROW LEVEL SECURITY;

ALTER TABLE public.household_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.household_invites FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "household_members_select" ON public.household_members;
CREATE POLICY "household_members_select" ON public.household_members
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = owner_id OR (SELECT auth.uid()) = member_id);

DROP POLICY IF EXISTS "household_members_insert" ON public.household_members;
CREATE POLICY "household_members_insert" ON public.household_members
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = owner_id);

DROP POLICY IF EXISTS "household_members_update" ON public.household_members;
CREATE POLICY "household_members_update" ON public.household_members
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

DROP POLICY IF EXISTS "household_members_delete" ON public.household_members;
CREATE POLICY "household_members_delete" ON public.household_members
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = owner_id OR (SELECT auth.uid()) = member_id);

DROP POLICY IF EXISTS "household_invites_select" ON public.household_invites;
CREATE POLICY "household_invites_select" ON public.household_invites
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = owner_id OR (SELECT auth.uid()) = accepted_by);

DROP POLICY IF EXISTS "household_invites_insert" ON public.household_invites;
CREATE POLICY "household_invites_insert" ON public.household_invites
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = owner_id);

DROP POLICY IF EXISTS "household_invites_update" ON public.household_invites;
CREATE POLICY "household_invites_update" ON public.household_invites
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

DROP POLICY IF EXISTS "household_invites_delete" ON public.household_invites;
CREATE POLICY "household_invites_delete" ON public.household_invites
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

-- Reset active_vault_owner_id when membership is deleted
CREATE OR REPLACE FUNCTION public.reset_active_vault_on_member_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.profiles
  SET active_vault_owner_id = NULL
  WHERE id = OLD.member_id
    AND active_vault_owner_id = OLD.owner_id;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_reset_active_vault_on_member_delete ON public.household_members;
CREATE TRIGGER trg_reset_active_vault_on_member_delete
AFTER DELETE ON public.household_members
FOR EACH ROW EXECUTE FUNCTION public.reset_active_vault_on_member_delete();

REVOKE ALL ON FUNCTION public.reset_active_vault_on_member_delete() FROM PUBLIC, anon, authenticated;

-- Vault authorization helper (SECURITY DEFINER to avoid RLS recursion)
CREATE OR REPLACE FUNCTION public.can_access_vault(p_owner_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    p_owner_id IS NOT NULL
    AND auth.uid() IS NOT NULL
    AND (
      p_owner_id = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.household_members hm
        WHERE hm.owner_id = p_owner_id
          AND hm.member_id = auth.uid()
      )
    );
$$;

REVOKE ALL ON FUNCTION public.can_access_vault(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_vault(uuid) TO authenticated;

-- Returns caller's currently active vault owner id (falls back to auth.uid())
CREATE OR REPLACE FUNCTION public.get_active_vault_owner_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (
      SELECT p.active_vault_owner_id
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.active_vault_owner_id IS NOT NULL
        AND (
          p.active_vault_owner_id = auth.uid()
          OR EXISTS (
            SELECT 1
            FROM public.household_members hm
            WHERE hm.owner_id = p.active_vault_owner_id
              AND hm.member_id = auth.uid()
          )
        )
    ),
    auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.get_active_vault_owner_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_active_vault_owner_id() TO authenticated;

-- Accept an invite code, join owner's vault, and switch active vault to it
CREATE OR REPLACE FUNCTION public.accept_household_invite(p_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_user_email text;
  v_normalized_code text;
  v_invite public.household_invites%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  v_normalized_code := upper(trim(coalesce(p_code, '')));
  IF v_normalized_code = '' THEN
    RAISE EXCEPTION 'INVALID_INVITE_CODE';
  END IF;

  SELECT * INTO v_invite
  FROM public.household_invites
  WHERE upper(invite_code) = v_normalized_code
    AND status = 'pending'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVITE_NOT_FOUND';
  END IF;

  IF v_invite.expires_at <= now() THEN
    UPDATE public.household_invites
    SET status = 'expired'
    WHERE id = v_invite.id;
    RAISE EXCEPTION 'INVITE_EXPIRED';
  END IF;

  IF v_invite.owner_id = v_uid THEN
    RAISE EXCEPTION 'CANNOT_JOIN_OWN_VAULT';
  END IF;

  IF v_invite.invited_email IS NOT NULL THEN
    SELECT email INTO v_user_email
    FROM public.profiles
    WHERE id = v_uid;

    IF lower(coalesce(v_user_email, '')) <> lower(trim(v_invite.invited_email)) THEN
      RAISE EXCEPTION 'INVITE_EMAIL_MISMATCH';
    END IF;
  END IF;

  INSERT INTO public.household_members (owner_id, member_id, role)
  VALUES (v_invite.owner_id, v_uid, 'editor')
  ON CONFLICT (owner_id, member_id) DO NOTHING;

  UPDATE public.household_invites
  SET status = 'accepted',
      accepted_by = v_uid,
      accepted_at = now()
  WHERE id = v_invite.id;

  UPDATE public.profiles
  SET active_vault_owner_id = v_invite.owner_id
  WHERE id = v_uid;

  RETURN v_invite.owner_id;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_household_invite(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_household_invite(text) TO authenticated;

-- List vaults shared WITH the caller
CREATE OR REPLACE FUNCTION public.get_my_shared_vaults()
RETURNS TABLE (
  owner_id uuid,
  owner_name text,
  owner_email text,
  role text,
  joined_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    hm.owner_id,
    coalesce(nullif(trim(p.full_name), ''), split_part(p.email, '@', 1)) AS owner_name,
    p.email AS owner_email,
    hm.role,
    hm.created_at AS joined_at
  FROM public.household_members hm
  JOIN public.profiles p ON p.id = hm.owner_id
  WHERE hm.member_id = auth.uid()
  ORDER BY hm.created_at ASC;
$$;

REVOKE ALL ON FUNCTION public.get_my_shared_vaults() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_shared_vaults() TO authenticated;

-- List members invited BY the caller
CREATE OR REPLACE FUNCTION public.get_my_vault_members()
RETURNS TABLE (
  member_id uuid,
  member_name text,
  member_email text,
  role text,
  joined_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    hm.member_id,
    coalesce(nullif(trim(p.full_name), ''), split_part(p.email, '@', 1)) AS member_name,
    p.email AS member_email,
    hm.role,
    hm.created_at AS joined_at
  FROM public.household_members hm
  JOIN public.profiles p ON p.id = hm.member_id
  WHERE hm.owner_id = auth.uid()
  ORDER BY hm.created_at ASC;
$$;

REVOKE ALL ON FUNCTION public.get_my_vault_members() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_vault_members() TO authenticated;

-- =====================================================================
-- PART B: Updated Vault-Aware RPCs & RLS Policies
-- =====================================================================

-- Atomic transfer RPC supporting active shared vault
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
  v_actor_id uuid := auth.uid();
  v_vault_id uuid := public.get_active_vault_owner_id();
  v_actor_name text;
  v_existing_id uuid;
  v_from_currency text;
  v_to_currency text;
  v_transfer_id uuid;
BEGIN
  IF v_actor_id IS NULL OR v_vault_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF NOT public.can_access_vault(v_vault_id) THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT';
  END IF;

  IF p_from_account_id = p_to_account_id THEN
    RAISE EXCEPTION 'SAME_ACCOUNT_TRANSFER';
  END IF;

  SELECT coalesce(nullif(trim(full_name), ''), split_part(email, '@', 1))
  INTO v_actor_name
  FROM public.profiles
  WHERE id = v_actor_id;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT id INTO v_existing_id
    FROM public.transfers
    WHERE user_id = v_vault_id
      AND idempotency_key = p_idempotency_key
      AND deleted_at IS NULL;

    IF FOUND THEN
      RETURN v_existing_id;
    END IF;
  END IF;

  SELECT currency INTO v_from_currency
  FROM public.accounts
  WHERE id = p_from_account_id
    AND user_id = v_vault_id
    AND deleted_at IS NULL
    AND is_active = true
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SOURCE_ACCOUNT_NOT_FOUND';
  END IF;

  SELECT currency INTO v_to_currency
  FROM public.accounts
  WHERE id = p_to_account_id
    AND user_id = v_vault_id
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
    transfer_date, description, notes, idempotency_key,
    created_by_user_id, created_by_name
  )
  VALUES (
    v_vault_id, p_from_account_id, p_to_account_id, round(p_amount, 2), v_from_currency,
    coalesce(p_transfer_date, now()), nullif(trim(coalesce(p_description, '')), ''),
    nullif(trim(coalesce(p_notes, '')), ''), p_idempotency_key,
    v_actor_id, v_actor_name
  )
  RETURNING id INTO v_transfer_id;

  RETURN v_transfer_id;
END;
$$;

-- Single-source account summaries RPC scoped to active vault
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
  WITH active_vault AS (
    SELECT public.get_active_vault_owner_id() AS vault_id
  ),
  tx_agg AS (
    SELECT
      t.account_id,
      coalesce(sum(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0)::numeric(14,2) AS income_total,
      coalesce(sum(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0)::numeric(14,2) AS expense_total
    FROM public.transactions t, active_vault av
    WHERE t.user_id = av.vault_id
      AND t.deleted_at IS NULL
    GROUP BY t.account_id
  ),
  tr_in AS (
    SELECT
      tr.to_account_id AS account_id,
      coalesce(sum(tr.amount), 0)::numeric(14,2) AS transfer_in_total
    FROM public.transfers tr, active_vault av
    WHERE tr.user_id = av.vault_id
      AND tr.deleted_at IS NULL
    GROUP BY tr.to_account_id
  ),
  tr_out AS (
    SELECT
      tr.from_account_id AS account_id,
      coalesce(sum(tr.amount), 0)::numeric(14,2) AS transfer_out_total
    FROM public.transfers tr, active_vault av
    WHERE tr.user_id = av.vault_id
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
  CROSS JOIN active_vault av
  LEFT JOIN tx_agg tx ON tx.account_id = a.id
  LEFT JOIN tr_in ti ON ti.account_id = a.id
  LEFT JOIN tr_out to_agg ON to_agg.account_id = a.id
  WHERE a.user_id = av.vault_id
    AND a.deleted_at IS NULL
  ORDER BY a.created_at ASC;
$$;

-- User-scoped recurring processor scoped to active vault
CREATE OR REPLACE FUNCTION public.process_user_due_recurring(p_as_of_date date DEFAULT CURRENT_DATE)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_vault_id uuid := public.get_active_vault_owner_id();
  v_rule RECORD;
  v_due date;
  v_created integer := 0;
  v_inserted_id uuid;
BEGIN
  IF v_actor_id IS NULL OR v_vault_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF NOT public.can_access_vault(v_vault_id) THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  FOR v_rule IN
    SELECT *
    FROM public.recurring_rules
    WHERE user_id = v_vault_id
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
        recurring_rule_id, occurrence_key, scheduled_for,
        created_by_name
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
        v_due,
        'Otomatik Plan'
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

-- RLS Policies updated to authorize owner OR invited household member via can_access_vault(user_id)

-- ACCOUNTS
DROP POLICY IF EXISTS "accounts_select_own" ON public.accounts;
CREATE POLICY "accounts_select_own" ON public.accounts
  FOR SELECT TO authenticated USING (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "accounts_insert_own" ON public.accounts;
CREATE POLICY "accounts_insert_own" ON public.accounts
  FOR INSERT TO authenticated WITH CHECK (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "accounts_update_own" ON public.accounts;
CREATE POLICY "accounts_update_own" ON public.accounts
  FOR UPDATE TO authenticated
  USING (public.can_access_vault(user_id))
  WITH CHECK (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "accounts_delete_own" ON public.accounts;
CREATE POLICY "accounts_delete_own" ON public.accounts
  FOR DELETE TO authenticated USING (public.can_access_vault(user_id));

-- CATEGORIES
DROP POLICY IF EXISTS "categories_select_system_or_own" ON public.categories;
CREATE POLICY "categories_select_system_or_own" ON public.categories
  FOR SELECT TO authenticated
  USING (is_system = true OR public.can_access_vault(user_id));

DROP POLICY IF EXISTS "categories_insert_own" ON public.categories;
CREATE POLICY "categories_insert_own" ON public.categories
  FOR INSERT TO authenticated
  WITH CHECK (is_system = false AND public.can_access_vault(user_id));

DROP POLICY IF EXISTS "categories_update_own" ON public.categories;
CREATE POLICY "categories_update_own" ON public.categories
  FOR UPDATE TO authenticated
  USING (is_system = false AND public.can_access_vault(user_id))
  WITH CHECK (is_system = false AND public.can_access_vault(user_id));

DROP POLICY IF EXISTS "categories_delete_own" ON public.categories;
CREATE POLICY "categories_delete_own" ON public.categories
  FOR DELETE TO authenticated
  USING (is_system = false AND public.can_access_vault(user_id));

-- TRANSACTIONS
DROP POLICY IF EXISTS "transactions_select_own" ON public.transactions;
CREATE POLICY "transactions_select_own" ON public.transactions
  FOR SELECT TO authenticated USING (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "transactions_insert_own" ON public.transactions;
CREATE POLICY "transactions_insert_own" ON public.transactions
  FOR INSERT TO authenticated WITH CHECK (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "transactions_update_own" ON public.transactions;
CREATE POLICY "transactions_update_own" ON public.transactions
  FOR UPDATE TO authenticated
  USING (public.can_access_vault(user_id))
  WITH CHECK (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "transactions_delete_own" ON public.transactions;
CREATE POLICY "transactions_delete_own" ON public.transactions
  FOR DELETE TO authenticated USING (public.can_access_vault(user_id));

-- TRANSFERS
DROP POLICY IF EXISTS "transfers_select_own" ON public.transfers;
CREATE POLICY "transfers_select_own" ON public.transfers
  FOR SELECT TO authenticated USING (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "transfers_insert_own" ON public.transfers;
CREATE POLICY "transfers_insert_own" ON public.transfers
  FOR INSERT TO authenticated WITH CHECK (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "transfers_update_own" ON public.transfers;
CREATE POLICY "transfers_update_own" ON public.transfers
  FOR UPDATE TO authenticated
  USING (public.can_access_vault(user_id))
  WITH CHECK (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "transfers_delete_own" ON public.transfers;
CREATE POLICY "transfers_delete_own" ON public.transfers
  FOR DELETE TO authenticated USING (public.can_access_vault(user_id));

-- TAGS
DROP POLICY IF EXISTS "tags_select_own" ON public.tags;
CREATE POLICY "tags_select_own" ON public.tags
  FOR SELECT TO authenticated USING (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "tags_insert_own" ON public.tags;
CREATE POLICY "tags_insert_own" ON public.tags
  FOR INSERT TO authenticated WITH CHECK (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "tags_update_own" ON public.tags;
CREATE POLICY "tags_update_own" ON public.tags
  FOR UPDATE TO authenticated
  USING (public.can_access_vault(user_id))
  WITH CHECK (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "tags_delete_own" ON public.tags;
CREATE POLICY "tags_delete_own" ON public.tags
  FOR DELETE TO authenticated USING (public.can_access_vault(user_id));

-- TRANSACTION_TAGS
DROP POLICY IF EXISTS "transaction_tags_select_own" ON public.transaction_tags;
CREATE POLICY "transaction_tags_select_own" ON public.transaction_tags
  FOR SELECT TO authenticated
  USING (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "transaction_tags_insert_own" ON public.transaction_tags;
CREATE POLICY "transaction_tags_insert_own" ON public.transaction_tags
  FOR INSERT TO authenticated
  WITH CHECK (
    public.can_access_vault(user_id)
    AND EXISTS (SELECT 1 FROM public.transactions t WHERE t.id = transaction_id AND t.user_id = public.transaction_tags.user_id AND public.can_access_vault(t.user_id))
    AND EXISTS (SELECT 1 FROM public.tags g WHERE g.id = tag_id AND g.user_id = public.transaction_tags.user_id AND public.can_access_vault(g.user_id))
  );

DROP POLICY IF EXISTS "transaction_tags_update_own" ON public.transaction_tags;
CREATE POLICY "transaction_tags_update_own" ON public.transaction_tags
  FOR UPDATE TO authenticated
  USING (public.can_access_vault(user_id))
  WITH CHECK (
    public.can_access_vault(user_id)
    AND EXISTS (SELECT 1 FROM public.transactions t WHERE t.id = transaction_id AND t.user_id = public.transaction_tags.user_id AND public.can_access_vault(t.user_id))
    AND EXISTS (SELECT 1 FROM public.tags g WHERE g.id = tag_id AND g.user_id = public.transaction_tags.user_id AND public.can_access_vault(g.user_id))
  );

DROP POLICY IF EXISTS "transaction_tags_delete_own" ON public.transaction_tags;
CREATE POLICY "transaction_tags_delete_own" ON public.transaction_tags
  FOR DELETE TO authenticated
  USING (public.can_access_vault(user_id));

-- RECURRING_RULES
DROP POLICY IF EXISTS "recurring_rules_select_own" ON public.recurring_rules;
CREATE POLICY "recurring_rules_select_own" ON public.recurring_rules
  FOR SELECT TO authenticated USING (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "recurring_rules_insert_own" ON public.recurring_rules;
CREATE POLICY "recurring_rules_insert_own" ON public.recurring_rules
  FOR INSERT TO authenticated WITH CHECK (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "recurring_rules_update_own" ON public.recurring_rules;
CREATE POLICY "recurring_rules_update_own" ON public.recurring_rules
  FOR UPDATE TO authenticated
  USING (public.can_access_vault(user_id))
  WITH CHECK (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "recurring_rules_delete_own" ON public.recurring_rules;
CREATE POLICY "recurring_rules_delete_own" ON public.recurring_rules
  FOR DELETE TO authenticated USING (public.can_access_vault(user_id));

-- BUDGETS
DROP POLICY IF EXISTS "budgets_select_own" ON public.budgets;
CREATE POLICY "budgets_select_own" ON public.budgets
  FOR SELECT TO authenticated USING (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "budgets_insert_own" ON public.budgets;
CREATE POLICY "budgets_insert_own" ON public.budgets
  FOR INSERT TO authenticated WITH CHECK (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "budgets_update_own" ON public.budgets;
CREATE POLICY "budgets_update_own" ON public.budgets
  FOR UPDATE TO authenticated
  USING (public.can_access_vault(user_id))
  WITH CHECK (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "budgets_delete_own" ON public.budgets;
CREATE POLICY "budgets_delete_own" ON public.budgets
  FOR DELETE TO authenticated USING (public.can_access_vault(user_id));

-- ACTIVITY_LOGS
DROP POLICY IF EXISTS "activity_logs_select_own" ON public.activity_logs;
CREATE POLICY "activity_logs_select_own" ON public.activity_logs
  FOR SELECT TO authenticated USING (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "activity_logs_insert_own" ON public.activity_logs;
CREATE POLICY "activity_logs_insert_own" ON public.activity_logs
  FOR INSERT TO authenticated WITH CHECK (public.can_access_vault(user_id));

-- NOTIFICATIONS
DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own" ON public.notifications
  FOR SELECT TO authenticated USING (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "notifications_insert_own" ON public.notifications;
CREATE POLICY "notifications_insert_own" ON public.notifications
  FOR INSERT TO authenticated WITH CHECK (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own" ON public.notifications
  FOR UPDATE TO authenticated
  USING (public.can_access_vault(user_id))
  WITH CHECK (public.can_access_vault(user_id));

DROP POLICY IF EXISTS "notifications_delete_own" ON public.notifications;
CREATE POLICY "notifications_delete_own" ON public.notifications
  FOR DELETE TO authenticated USING (public.can_access_vault(user_id));

-- STORAGE POLICIES FOR receipts BUCKET
DROP POLICY IF EXISTS "receipts_select_own" ON storage.objects;
CREATE POLICY "receipts_select_own" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'receipts'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.can_access_vault(((storage.foldername(name))[1])::uuid)
  );

DROP POLICY IF EXISTS "receipts_insert_own" ON storage.objects;
CREATE POLICY "receipts_insert_own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'receipts'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.can_access_vault(((storage.foldername(name))[1])::uuid)
  );

DROP POLICY IF EXISTS "receipts_update_own" ON storage.objects;
CREATE POLICY "receipts_update_own" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'receipts'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.can_access_vault(((storage.foldername(name))[1])::uuid)
  )
  WITH CHECK (
    bucket_id = 'receipts'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.can_access_vault(((storage.foldername(name))[1])::uuid)
  );

DROP POLICY IF EXISTS "receipts_delete_own" ON storage.objects;
CREATE POLICY "receipts_delete_own" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'receipts'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.can_access_vault(((storage.foldername(name))[1])::uuid)
  );
