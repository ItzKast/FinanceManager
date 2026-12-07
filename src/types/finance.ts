export type AccountType = "cash" | "checking" | "savings" | "other";

export type TransactionType = "expense" | "income" | "transfer";

export type StandingOrderType = "expense" | "transfer";

export type TabId = "dashboard" | "analytics" | "automation" | "sync";

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  initial_balance: number;
  interest_rate: number | null; // % p.a., primarily for savings accounts
  color: string;
  sort_order: number;
  created_at: string; // ISO string
  updated_at?: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  account_id: string;
  to_account_id: string | null; // only for transfers
  category: string;
  note: string;
  date: string; // YYYY-MM-DD
  is_round_up: boolean;
  parent_transaction_id: string | null;
  idempotency_key: string | null;
  created_at: string; // ISO string
}

export interface StandingOrder {
  id: string;
  title: string;
  amount: number;
  day_of_month: number; // 1..31
  type: StandingOrderType;
  account_id: string;
  to_account_id: string | null;
  category: string;
  is_active: boolean;
  start_date: string; // YYYY-MM-DD
  last_executed_month: string | null; // YYYY-MM
  created_at: string;
  updated_at?: string;
}

export interface RoomSettings {
  default_savings_account_id: string | null;
  round_up_default_enabled: boolean;
  last_processed_date: string | null; // YYYY-MM-DD
}

export interface FinanceBackup {
  version: number;
  exported_at: string;
  settings: RoomSettings;
  accounts: Account[];
  transactions: Transaction[];
  standing_orders: StandingOrder[];
}

export interface RoomPairing {
  code: string; // e.g. "FIN-4821"
  pin: string; // e.g. "2026"
  roomKey: string; // combined normalized key used as room_code in Supabase
}

export type SyncStatus = "local" | "syncing" | "synced" | "error" | "offline";
