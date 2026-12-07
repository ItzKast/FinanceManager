-- ============================================================================
-- Moje Finance PWA — Supabase PostgreSQL Schema & Realtime Setup
-- ============================================================================
-- Run this entire script once in your Supabase Dashboard -> SQL Editor.
-- Safe to re-run (idempotent). Explicitly grants schema, sequence, and
-- per-table GRANT ALL + anon/authenticated RLS policies so there are
-- never "permission denied" errors.
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- ============================================================================
-- 1. Rooms table (shared settings & catch-up watermark per Room Code + PIN)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.rooms (
  room_code TEXT PRIMARY KEY,
  default_savings_account_id UUID NULL,
  round_up_default_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_processed_date DATE NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT ALL ON TABLE public.rooms TO anon, authenticated;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anon full access to rooms" ON public.rooms;
CREATE POLICY "Allow anon full access to rooms"
  ON public.rooms
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- 2. Accounts table (Cash, Checking, Savings with % p.a., Other)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.accounts (
  id UUID PRIMARY KEY,
  room_code TEXT NOT NULL REFERENCES public.rooms(room_code) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('cash', 'checking', 'savings', 'other')),
  initial_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  interest_rate NUMERIC(6, 3) NULL CHECK (interest_rate IS NULL OR interest_rate >= 0),
  color TEXT NOT NULL DEFAULT '#007AFF',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_accounts_room_code
  ON public.accounts(room_code);

GRANT ALL ON TABLE public.accounts TO anon, authenticated;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anon full access to accounts" ON public.accounts;
CREATE POLICY "Allow anon full access to accounts"
  ON public.accounts
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- 3. Transactions table (Expenses, Incomes, Transfers, Round-Ups, Interest, Standing Orders)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY,
  room_code TEXT NOT NULL REFERENCES public.rooms(room_code) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('expense', 'income', 'transfer')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  to_account_id UUID NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'Ostatní',
  note TEXT NOT NULL DEFAULT '',
  date DATE NOT NULL,
  is_round_up BOOLEAN NOT NULL DEFAULT FALSE,
  parent_transaction_id UUID NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  idempotency_key TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_transactions_room_idempotency UNIQUE (room_code, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_transactions_room_date
  ON public.transactions(room_code, date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_parent
  ON public.transactions(parent_transaction_id)
  WHERE parent_transaction_id IS NOT NULL;

GRANT ALL ON TABLE public.transactions TO anon, authenticated;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anon full access to transactions" ON public.transactions;
CREATE POLICY "Allow anon full access to transactions"
  ON public.transactions
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- 4. Standing Orders table (Trvalé platby)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.standing_orders (
  id UUID PRIMARY KEY,
  room_code TEXT NOT NULL REFERENCES public.rooms(room_code) ON DELETE CASCADE,
  title TEXT NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  day_of_month INTEGER NOT NULL CHECK (day_of_month BETWEEN 1 AND 31),
  type TEXT NOT NULL CHECK (type IN ('expense', 'transfer')),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  to_account_id UUID NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'Ostatní',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  last_executed_month TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_standing_orders_room_code
  ON public.standing_orders(room_code);

GRANT ALL ON TABLE public.standing_orders TO anon, authenticated;
ALTER TABLE public.standing_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anon full access to standing_orders" ON public.standing_orders;
CREATE POLICY "Allow anon full access to standing_orders"
  ON public.standing_orders
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- Sequence & Default Privileges Safety Net
-- ============================================================================
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- ============================================================================
-- Supabase Realtime Publication (Instant sync between iPhone & iPad)
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['rooms', 'accounts', 'transactions', 'standing_orders']
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;
