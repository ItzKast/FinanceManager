"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  Account,
  AccountType,
  FinanceBackup,
  RoomPairing,
  RoomSettings,
  StandingOrder,
  StandingOrderType,
  SyncStatus,
  Transaction,
  TransactionType,
} from "@/types/finance";
import {
  buildRoomKey,
  clearCustomSupabaseCredentials,
  getActiveSupabaseConfig,
  getSupabaseClient,
  isSupabaseAvailable,
  saveCustomSupabaseCredentials,
  type SupabaseCredentialsConfig,
} from "@/lib/supabase";
import {
  calculateRoundUpSave,
  getAllAccountBalances,
  getTotalNetWorth,
} from "@/lib/finance";
import { runCatchUpEngine } from "@/lib/catchup";
import { createDemoDataset } from "@/lib/demo-data";
import {
  formatCzk,
  generateUuid,
  getTodayDateString,
  roundCzk,
} from "@/lib/format";

const STORAGE_DATA_KEY = "moje_finance_data_v1";
const STORAGE_PAIRING_KEY = "moje_finance_pairing_v1";

interface LocalPersistedState {
  settings: RoomSettings;
  accounts: Account[];
  transactions: Transaction[];
  standingOrders: StandingOrder[];
}

interface DbRoomRow {
  room_code: string;
  default_savings_account_id: string | null;
  round_up_default_enabled: boolean | null;
  last_processed_date: string | null;
}

interface DbAccountRow {
  id: string;
  room_code: string;
  name: string;
  type: AccountType;
  initial_balance: number | string;
  interest_rate: number | string | null;
  color: string | null;
  sort_order: number | null;
  created_at: string;
  updated_at?: string;
}

interface DbTransactionRow {
  id: string;
  room_code: string;
  type: TransactionType;
  amount: number | string;
  account_id: string;
  to_account_id: string | null;
  category: string | null;
  note: string | null;
  date: string;
  is_round_up: boolean | null;
  parent_transaction_id: string | null;
  idempotency_key: string | null;
  created_at: string;
}

interface DbStandingOrderRow {
  id: string;
  room_code: string;
  title: string;
  amount: number | string;
  day_of_month: number | string;
  type: StandingOrderType;
  account_id: string;
  to_account_id: string | null;
  category: string | null;
  is_active: boolean | null;
  start_date: string;
  last_executed_month: string | null;
  created_at: string;
  updated_at?: string;
}

const DEFAULT_SETTINGS: RoomSettings = {
  default_savings_account_id: null,
  round_up_default_enabled: true,
  last_processed_date: null,
};

export interface ToastMessage {
  id: string;
  text: string;
  tone: "info" | "success" | "error";
}

export interface PendingInvitePairing {
  code: string;
  pin: string;
}

interface FinanceContextValue {
  hydrated: boolean;
  accounts: Account[];
  transactions: Transaction[];
  standingOrders: StandingOrder[];
  settings: RoomSettings;
  balances: Record<string, number>;
  netWorth: number;
  pairing: RoomPairing | null;
  pendingInvite: PendingInvitePairing | null;
  clearPendingInvite: () => void;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  supabaseConfig: SupabaseCredentialsConfig;
  supabaseAvailable: boolean;
  updateSupabaseCredentials: (url: string, anonKey: string) => void;
  resetSupabaseCredentials: () => void;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage["tone"]) => void;

  // Accounts CRUD
  addAccount: (input: {
    name: string;
    type: AccountType;
    initial_balance: number;
    interest_rate: number | null;
    color: string;
  }) => Promise<void>;
  updateAccount: (
    id: string,
    patch: Partial<Omit<Account, "id" | "created_at">>
  ) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;

  // Transactions CRUD
  addTransaction: (input: {
    type: TransactionType;
    amount: number;
    account_id: string;
    to_account_id?: string | null;
    category: string;
    note: string;
    date: string;
    applyRoundUp?: boolean;
  }) => Promise<void>;
  updateTransaction: (
    id: string,
    patch: Partial<Omit<Transaction, "id" | "created_at">>
  ) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;

  // Standing Orders CRUD
  addStandingOrder: (input: {
    title: string;
    amount: number;
    day_of_month: number;
    type: StandingOrderType;
    account_id: string;
    to_account_id?: string | null;
    category: string;
    start_date: string;
    is_active?: boolean;
  }) => Promise<void>;
  updateStandingOrder: (
    id: string,
    patch: Partial<Omit<StandingOrder, "id" | "created_at">>
  ) => Promise<void>;
  deleteStandingOrder: (id: string) => Promise<void>;

  // Settings & Catch-up
  updateSettings: (patch: Partial<RoomSettings>) => Promise<void>;
  runManualCatchUp: () => Promise<number>;

  // Cloud Sync (Room Code + PIN)
  createCloudRoom: (code: string, pin: string) => Promise<boolean>;
  joinCloudRoom: (code: string, pin: string) => Promise<boolean>;
  disconnectCloudRoom: () => void;
  forceSyncNow: () => Promise<void>;

  // Backup & Demo
  exportBackupJson: () => FinanceBackup;
  importBackupJson: (backup: FinanceBackup) => Promise<void>;
  loadDemoData: () => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

function sortTransactions(list: Transaction[]): Transaction[] {
  return [...list].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.created_at.localeCompare(a.created_at);
  });
}

function normalizeNumber(val: unknown, fallback = 0): number {
  const n = typeof val === "number" ? val : Number(val);
  return Number.isFinite(n) ? roundCzk(n) : fallback;
}

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [standingOrders, setStandingOrders] = useState<StandingOrder[]>([]);
  const [settings, setSettings] = useState<RoomSettings>(DEFAULT_SETTINGS);
  const [pairing, setPairing] = useState<RoomPairing | null>(null);
  const [pendingInvite, setPendingInvite] =
    useState<PendingInvitePairing | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("local");
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [supabaseConfig, setSupabaseConfig] =
    useState<SupabaseCredentialsConfig>(() => getActiveSupabaseConfig());
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateRef = useRef({
    accounts,
    transactions,
    standingOrders,
    settings,
    pairing,
  });

  useEffect(() => {
    stateRef.current = {
      accounts,
      transactions,
      standingOrders,
      settings,
      pairing,
    };
  }, [accounts, transactions, standingOrders, settings, pairing]);

  const showToast = useCallback(
    (text: string, tone: ToastMessage["tone"] = "info") => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast({ id: generateUuid(), text, tone });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 3600);
    },
    []
  );

  const clearPendingInvite = useCallback(() => {
    setPendingInvite(null);
  }, []);

  // Persist local cache whenever data changes after hydration
  const persistLocal = useCallback((data: LocalPersistedState) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    persistLocal({ settings, accounts, transactions, standingOrders });
  }, [hydrated, settings, accounts, transactions, standingOrders, persistLocal]);

  // Execute catch-up against a given dataset and sync results to Supabase if connected
  const applyCatchUp = useCallback(
    async (
      currentAccounts: Account[],
      currentTransactions: Transaction[],
      currentOrders: StandingOrder[],
      currentSettings: RoomSettings,
      activePairing: RoomPairing | null,
      notifyIfGenerated = true
    ) => {
      const result = runCatchUpEngine({
        accounts: currentAccounts,
        transactions: currentTransactions,
        standingOrders: currentOrders,
        settings: currentSettings,
        today: getTodayDateString(),
      });

      const hasNewTx = result.newTransactions.length > 0;
      const watermarkChanged =
        result.newLastProcessedDate !== currentSettings.last_processed_date;

      if (!hasNewTx && !watermarkChanged) {
        return 0;
      }

      const mergedTransactions = hasNewTx
        ? sortTransactions([...currentTransactions, ...result.newTransactions])
        : currentTransactions;

      const updatedOrderMap = new Map<string, StandingOrder>(
        result.updatedStandingOrders.map((o: StandingOrder) => [o.id, o])
      );
      const mergedOrders =
        updatedOrderMap.size > 0
          ? currentOrders.map(
              (o: StandingOrder) => updatedOrderMap.get(o.id) ?? o
            )
          : currentOrders;

      const nextSettings: RoomSettings = {
        ...currentSettings,
        last_processed_date: result.newLastProcessedDate,
      };

      setTransactions(mergedTransactions);
      setStandingOrders(mergedOrders);
      setSettings(nextSettings);

      // Push generated records to Supabase idempotently
      const sb = getSupabaseClient();
      if (sb && activePairing) {
        try {
          if (hasNewTx) {
            const rows = result.newTransactions.map((tx: Transaction) => ({
              ...tx,
              room_code: activePairing.roomKey,
            }));
            await sb.from("transactions").upsert(rows, {
              onConflict: "room_code,idempotency_key",
              ignoreDuplicates: true,
            });
          }

          for (const ord of result.updatedStandingOrders) {
            await sb
              .from("standing_orders")
              .update({
                last_executed_month: ord.last_executed_month,
                updated_at: new Date().toISOString(),
              })
              .eq("id", ord.id)
              .eq("room_code", activePairing.roomKey);
          }

          await sb
            .from("rooms")
            .update({
              last_processed_date: result.newLastProcessedDate,
              updated_at: new Date().toISOString(),
            })
            .eq("room_code", activePairing.roomKey);
        } catch {
          // Will resync on next refresh
        }
      }

      if (hasNewTx && notifyIfGenerated) {
        const parts: string[] = [];
        if (result.summary.interestCount > 0) {
          parts.push(`úroky (${result.summary.interestCount}×)`);
        }
        if (result.summary.standingOrderCount > 0) {
          parts.push(`trvalé platby (${result.summary.standingOrderCount}×)`);
        }
        showToast(`Automaticky zaúčtováno: ${parts.join(", ")}`, "success");
      }

      return result.newTransactions.length;
    },
    [showToast]
  );

  // Pull full room state from Supabase
  const pullFromSupabase = useCallback(
    async (
      activePairing: RoomPairing,
      runCatchUpAfter = true
    ): Promise<boolean> => {
      const sb = getSupabaseClient();
      if (!sb) {
        setSyncStatus("local");
        return false;
      }

      setSyncStatus("syncing");
      setSyncError(null);

      try {
        const roomCode = activePairing.roomKey;
        const [roomRes, accRes, txRes, ordRes] = await Promise.all([
          sb.from("rooms").select("*").eq("room_code", roomCode).maybeSingle(),
          sb
            .from("accounts")
            .select("*")
            .eq("room_code", roomCode)
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: true }),
          sb
            .from("transactions")
            .select("*")
            .eq("room_code", roomCode)
            .order("date", { ascending: false })
            .order("created_at", { ascending: false }),
          sb
            .from("standing_orders")
            .select("*")
            .eq("room_code", roomCode)
            .order("day_of_month", { ascending: true }),
        ]);

        if (roomRes.error) throw roomRes.error;
        if (accRes.error) throw accRes.error;
        if (txRes.error) throw txRes.error;
        if (ordRes.error) throw ordRes.error;

        const roomRow = roomRes.data as DbRoomRow | null;
        if (!roomRow) {
          setSyncStatus("error");
          setSyncError("Profil s tímto ID a PINem neexistuje.");
          return false;
        }

        const fetchedSettings: RoomSettings = {
          default_savings_account_id: roomRow.default_savings_account_id ?? null,
          round_up_default_enabled: roomRow.round_up_default_enabled ?? true,
          last_processed_date: roomRow.last_processed_date ?? null,
        };

        const accountRows = (accRes.data ?? []) as DbAccountRow[];
        const fetchedAccounts: Account[] = accountRows.map(
          (row: DbAccountRow) => ({
            id: row.id,
            name: row.name,
            type: row.type,
            initial_balance: normalizeNumber(row.initial_balance),
            interest_rate:
              row.interest_rate === null || row.interest_rate === undefined
                ? null
                : normalizeNumber(row.interest_rate),
            color: row.color ?? "#007AFF",
            sort_order: Number(row.sort_order ?? 0),
            created_at: row.created_at,
            updated_at: row.updated_at,
          })
        );

        const transactionRows = (txRes.data ?? []) as DbTransactionRow[];
        const fetchedTransactions: Transaction[] = sortTransactions(
          transactionRows.map((row: DbTransactionRow) => ({
            id: row.id,
            type: row.type,
            amount: normalizeNumber(row.amount),
            account_id: row.account_id,
            to_account_id: row.to_account_id ?? null,
            category: row.category ?? "Ostatní",
            note: row.note ?? "",
            date: String(row.date).slice(0, 10),
            is_round_up: Boolean(row.is_round_up),
            parent_transaction_id: row.parent_transaction_id ?? null,
            idempotency_key: row.idempotency_key ?? null,
            created_at: row.created_at,
          }))
        );

        const orderRows = (ordRes.data ?? []) as DbStandingOrderRow[];
        const fetchedOrders: StandingOrder[] = orderRows.map(
          (row: DbStandingOrderRow) => ({
            id: row.id,
            title: row.title,
            amount: normalizeNumber(row.amount),
            day_of_month: Number(row.day_of_month),
            type: row.type,
            account_id: row.account_id,
            to_account_id: row.to_account_id ?? null,
            category: row.category ?? "Ostatní",
            is_active: Boolean(row.is_active),
            start_date: String(row.start_date).slice(0, 10),
            last_executed_month: row.last_executed_month ?? null,
            created_at: row.created_at,
            updated_at: row.updated_at,
          })
        );

        setSettings(fetchedSettings);
        setAccounts(fetchedAccounts);
        setTransactions(fetchedTransactions);
        setStandingOrders(fetchedOrders);
        setSyncStatus("synced");
        setLastSyncedAt(new Date().toISOString());

        if (runCatchUpAfter) {
          await applyCatchUp(
            fetchedAccounts,
            fetchedTransactions,
            fetchedOrders,
            fetchedSettings,
            activePairing,
            true
          );
        }

        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Chyba při synchronizaci se Supabase";
        setSyncStatus(
          typeof navigator !== "undefined" && !navigator.onLine
            ? "offline"
            : "error"
        );
        setSyncError(msg);
        return false;
      }
    },
    [applyCatchUp]
  );

  // Push complete local dataset into a Supabase room (used on room creation or JSON restore)
  const pushFullRoomToSupabase = useCallback(
    async (
      activePairing: RoomPairing,
      data: LocalPersistedState,
      replaceExisting = false
    ): Promise<boolean> => {
      const sb = getSupabaseClient();
      if (!sb) return false;

      setSyncStatus("syncing");
      setSyncError(null);

      try {
        const roomCode = activePairing.roomKey;
        const { error: roomErr } = await sb.from("rooms").upsert(
          {
            room_code: roomCode,
            default_savings_account_id: data.settings.default_savings_account_id,
            round_up_default_enabled: data.settings.round_up_default_enabled,
            last_processed_date: data.settings.last_processed_date,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "room_code" }
        );
        if (roomErr) throw roomErr;

        if (replaceExisting) {
          await sb.from("standing_orders").delete().eq("room_code", roomCode);
          await sb.from("transactions").delete().eq("room_code", roomCode);
          await sb.from("accounts").delete().eq("room_code", roomCode);
        }

        if (data.accounts.length > 0) {
          const { error } = await sb.from("accounts").upsert(
            data.accounts.map((a: Account) => ({ ...a, room_code: roomCode })),
            { onConflict: "id" }
          );
          if (error) throw error;
        }

        // Insert parent transactions before child round-up transactions so FK parent_transaction_id succeeds
        const parentTxs = data.transactions.filter(
          (t: Transaction) => !t.parent_transaction_id
        );
        const childTxs = data.transactions.filter((t: Transaction) =>
          Boolean(t.parent_transaction_id)
        );

        if (parentTxs.length > 0) {
          const { error } = await sb.from("transactions").upsert(
            parentTxs.map((t: Transaction) => ({ ...t, room_code: roomCode })),
            { onConflict: "id" }
          );
          if (error) throw error;
        }
        if (childTxs.length > 0) {
          const { error } = await sb.from("transactions").upsert(
            childTxs.map((t: Transaction) => ({ ...t, room_code: roomCode })),
            { onConflict: "id" }
          );
          if (error) throw error;
        }

        if (data.standingOrders.length > 0) {
          const { error } = await sb.from("standing_orders").upsert(
            data.standingOrders.map((o: StandingOrder) => ({
              ...o,
              room_code: roomCode,
            })),
            { onConflict: "id" }
          );
          if (error) throw error;
        }

        setSyncStatus("synced");
        setLastSyncedAt(new Date().toISOString());
        return true;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Chyba při ukládání do cloudu";
        setSyncStatus("error");
        setSyncError(msg);
        return false;
      }
    },
    []
  );

  // Device-level Supabase credentials override (stored in localStorage)
  const updateSupabaseCredentials = useCallback(
    (url: string, anonKey: string) => {
      const nextCfg = saveCustomSupabaseCredentials(url, anonKey);
      setSupabaseConfig(nextCfg);
      setSyncError(null);
      if (nextCfg.source !== "none") {
        showToast("Supabase přihlašovací údaje uloženy do zařízení", "success");
        const activePair = stateRef.current.pairing;
        if (activePair) {
          void pullFromSupabase(activePair, true);
        }
      } else {
        showToast("Zadejte platnou Project URL (https://...) a Anon Key", "error");
      }
    },
    [pullFromSupabase, showToast]
  );

  const resetSupabaseCredentials = useCallback(() => {
    const nextCfg = clearCustomSupabaseCredentials();
    setSupabaseConfig(nextCfg);
    setSyncError(null);
    showToast(
      nextCfg.source === "env"
        ? "Obnoveno na výchozí Env proměnné"
        : "Vlastní Supabase údaje vymazány",
      "info"
    );
    const activePair = stateRef.current.pairing;
    if (activePair && nextCfg.source !== "none") {
      void pullFromSupabase(activePair, true);
    }
  }, [pullFromSupabase, showToast]);

  // Initial hydration from localStorage + optional URL invite (?room=...&pin=...) + Supabase pull + catch-up
  useEffect(() => {
    if (typeof window === "undefined") return;

    const activeCfg = getActiveSupabaseConfig();
    setSupabaseConfig(activeCfg);

    let loadedData: LocalPersistedState = {
      settings: DEFAULT_SETTINGS,
      accounts: [],
      transactions: [],
      standingOrders: [],
    };
    let loadedPairing: RoomPairing | null = null;

    try {
      const raw = window.localStorage.getItem(STORAGE_DATA_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LocalPersistedState>;
        loadedData = {
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
          accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
          transactions: Array.isArray(parsed.transactions)
            ? sortTransactions(parsed.transactions)
            : [],
          standingOrders: Array.isArray(parsed.standingOrders)
            ? parsed.standingOrders
            : [],
        };
      }
      const rawPair = window.localStorage.getItem(STORAGE_PAIRING_KEY);
      if (rawPair) {
        const parsedPair = JSON.parse(rawPair) as RoomPairing;
        if (parsedPair.code && parsedPair.pin && parsedPair.roomKey) {
          loadedPairing = parsedPair;
        }
      }
    } catch {
      // Fall back to empty state
    }

    // Check if opened via a shared iPhone/iPad pairing link (?profile=XXX&pin=YYYY or legacy ?room=...)
    const params = new URLSearchParams(window.location.search);
    const inviteRoom = (params.get("profile") ?? params.get("room") ?? "")
      .trim()
      .toUpperCase();
    const invitePin = params.get("pin")?.trim() ?? "";
    if (inviteRoom && invitePin.length >= 4) {
      setPendingInvite({ code: inviteRoom, pin: invitePin });
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, "", cleanUrl);
    }

    setSettings(loadedData.settings);
    setAccounts(loadedData.accounts);
    setTransactions(loadedData.transactions);
    setStandingOrders(loadedData.standingOrders);
    setPairing(loadedPairing);
    setHydrated(true);

    if (loadedPairing && activeCfg.source !== "none") {
      void pullFromSupabase(loadedPairing, true);
    } else {
      setSyncStatus("local");
      void applyCatchUp(
        loadedData.accounts,
        loadedData.transactions,
        loadedData.standingOrders,
        loadedData.settings,
        null,
        true
      );
    }
  }, [applyCatchUp, pullFromSupabase]);

  // Supabase Realtime subscription for instant iPhone <-> iPad updates
  useEffect(() => {
    if (!hydrated || !pairing) return;
    const sb = getSupabaseClient();
    if (!sb) return;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void pullFromSupabase(pairing, false);
      }, 300);
    };

    const filter = `room_code=eq.${pairing.roomKey}`;
    const channelName = `room:${pairing.roomKey}:${supabaseConfig.source}:${supabaseConfig.url.length}`;
    const channel = sb
      .channel(channelName)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rooms", filter },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "accounts", filter },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "transactions", filter },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "standing_orders", filter },
        scheduleRefresh
      )
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      void sb.removeChannel(channel);
    };
  }, [hydrated, pairing, supabaseConfig.source, supabaseConfig.url, pullFromSupabase]);

  // Re-check catch-up & sync when user returns to PWA from iOS Home Screen
  useEffect(() => {
    if (!hydrated) return;
    const handleVisibility = () => {
      if (document.visibilityState !== "visible") return;
      const cur = stateRef.current;
      if (cur.pairing && isSupabaseAvailable()) {
        void pullFromSupabase(cur.pairing, true);
      } else {
        void applyCatchUp(
          cur.accounts,
          cur.transactions,
          cur.standingOrders,
          cur.settings,
          null,
          true
        );
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [hydrated, applyCatchUp, pullFromSupabase]);

  // ========================
  // Accounts CRUD
  // ========================
  const addAccount = useCallback(
    async (input: {
      name: string;
      type: AccountType;
      initial_balance: number;
      interest_rate: number | null;
      color: string;
    }) => {
      const now = new Date().toISOString();
      const newAcc: Account = {
        id: generateUuid(),
        name: input.name.trim(),
        type: input.type,
        initial_balance: roundCzk(input.initial_balance),
        interest_rate:
          input.type === "savings" && input.interest_rate !== null
            ? roundCzk(input.interest_rate)
            : null,
        color: input.color,
        sort_order: stateRef.current.accounts.length,
        created_at: now,
        updated_at: now,
      };

      const nextAccounts = [...stateRef.current.accounts, newAcc];
      setAccounts(nextAccounts);

      let autoSetDefault = false;
      if (
        newAcc.type === "savings" &&
        !stateRef.current.settings.default_savings_account_id
      ) {
        autoSetDefault = true;
        setSettings((prev) => ({
          ...prev,
          default_savings_account_id: newAcc.id,
        }));
      }

      const sb = getSupabaseClient();
      const activePair = stateRef.current.pairing;
      if (sb && activePair) {
        const { error } = await sb
          .from("accounts")
          .insert({ ...newAcc, room_code: activePair.roomKey });
        if (error) {
          setSyncError(error.message);
          showToast("Chyba ukládání účtu do cloudu", "error");
        } else {
          if (autoSetDefault) {
            await sb
              .from("rooms")
              .update({
                default_savings_account_id: newAcc.id,
                updated_at: now,
              })
              .eq("room_code", activePair.roomKey);
          }
          setLastSyncedAt(now);
        }
      }

      showToast(`Účet „${newAcc.name}“ byl přidán`, "success");
    },
    [showToast]
  );

  const updateAccount = useCallback(
    async (id: string, patch: Partial<Omit<Account, "id" | "created_at">>) => {
      const now = new Date().toISOString();
      setAccounts((prev) =>
        prev.map((acc: Account) =>
          acc.id === id
            ? {
                ...acc,
                ...patch,
                initial_balance:
                  patch.initial_balance !== undefined
                    ? roundCzk(patch.initial_balance)
                    : acc.initial_balance,
                updated_at: now,
              }
            : acc
        )
      );

      const sb = getSupabaseClient();
      const activePair = stateRef.current.pairing;
      if (sb && activePair) {
        const { error } = await sb
          .from("accounts")
          .update({ ...patch, updated_at: now })
          .eq("id", id)
          .eq("room_code", activePair.roomKey);
        if (error) setSyncError(error.message);
        else setLastSyncedAt(now);
      }

      showToast("Účet byl upraven", "success");
    },
    [showToast]
  );

  const deleteAccount = useCallback(
    async (id: string) => {
      setAccounts((prev) => prev.filter((a: Account) => a.id !== id));
      setTransactions((prev) =>
        prev.filter(
          (t: Transaction) => t.account_id !== id && t.to_account_id !== id
        )
      );
      setStandingOrders((prev) =>
        prev.filter(
          (o: StandingOrder) => o.account_id !== id && o.to_account_id !== id
        )
      );

      let clearDefault = false;
      if (stateRef.current.settings.default_savings_account_id === id) {
        clearDefault = true;
        setSettings((prev) => ({
          ...prev,
          default_savings_account_id: null,
        }));
      }

      const sb = getSupabaseClient();
      const activePair = stateRef.current.pairing;
      if (sb && activePair) {
        await sb
          .from("accounts")
          .delete()
          .eq("id", id)
          .eq("room_code", activePair.roomKey);
        if (clearDefault) {
          await sb
            .from("rooms")
            .update({
              default_savings_account_id: null,
              updated_at: new Date().toISOString(),
            })
            .eq("room_code", activePair.roomKey);
        }
        setLastSyncedAt(new Date().toISOString());
      }

      showToast("Účet byl smazán", "info");
    },
    [showToast]
  );

  // ========================
  // Transactions CRUD + "Platím a spořím"
  // ========================
  const addTransaction = useCallback(
    async (input: {
      type: TransactionType;
      amount: number;
      account_id: string;
      to_account_id?: string | null;
      category: string;
      note: string;
      date: string;
      applyRoundUp?: boolean;
    }) => {
      const now = new Date().toISOString();
      const cleanAmount = roundCzk(input.amount);
      const mainTx: Transaction = {
        id: generateUuid(),
        type: input.type,
        amount: cleanAmount,
        account_id: input.account_id,
        to_account_id:
          input.type === "transfer" ? (input.to_account_id ?? null) : null,
        category: input.category,
        note: input.note.trim(),
        date: input.date,
        is_round_up: false,
        parent_transaction_id: null,
        idempotency_key: null,
        created_at: now,
      };

      const toInsert: Transaction[] = [mainTx];

      const defaultSavingsId =
        stateRef.current.settings.default_savings_account_id;
      const savingsExists = stateRef.current.accounts.some(
        (a: Account) => a.id === defaultSavingsId
      );

      let roundUpAmount = 0;
      if (
        input.type === "expense" &&
        input.applyRoundUp &&
        defaultSavingsId &&
        savingsExists &&
        defaultSavingsId !== input.account_id
      ) {
        roundUpAmount = calculateRoundUpSave(cleanAmount);
        if (roundUpAmount > 0) {
          const roundUpTx: Transaction = {
            id: generateUuid(),
            type: "transfer",
            amount: roundUpAmount,
            account_id: input.account_id,
            to_account_id: defaultSavingsId,
            category: "Spoření",
            note: `Platím a spořím (${formatCzk(cleanAmount)})`,
            date: input.date,
            is_round_up: true,
            parent_transaction_id: mainTx.id,
            idempotency_key: null,
            created_at: new Date(Date.now() + 1).toISOString(),
          };
          toInsert.push(roundUpTx);
        }
      }

      setTransactions((prev) => sortTransactions([...toInsert, ...prev]));

      const sb = getSupabaseClient();
      const activePair = stateRef.current.pairing;
      if (sb && activePair) {
        for (const tx of toInsert) {
          const { error } = await sb
            .from("transactions")
            .insert({ ...tx, room_code: activePair.roomKey });
          if (error) {
            setSyncError(error.message);
            showToast("Chyba ukládání transakce do cloudu", "error");
          }
        }
        setLastSyncedAt(now);
      }

      if (roundUpAmount > 0) {
        showToast(
          `Platba uložena + ušetřeno ${formatCzk(roundUpAmount)}`,
          "success"
        );
      } else {
        showToast("Transakce byla přidána", "success");
      }
    },
    [showToast]
  );

  const updateTransaction = useCallback(
    async (
      id: string,
      patch: Partial<Omit<Transaction, "id" | "created_at">>
    ) => {
      setTransactions((prev) =>
        sortTransactions(
          prev.map((tx: Transaction) =>
            tx.id === id
              ? {
                  ...tx,
                  ...patch,
                  amount:
                    patch.amount !== undefined
                      ? roundCzk(patch.amount)
                      : tx.amount,
                }
              : tx
          )
        )
      );

      const sb = getSupabaseClient();
      const activePair = stateRef.current.pairing;
      if (sb && activePair) {
        const { error } = await sb
          .from("transactions")
          .update(patch)
          .eq("id", id)
          .eq("room_code", activePair.roomKey);
        if (error) setSyncError(error.message);
        else setLastSyncedAt(new Date().toISOString());
      }

      showToast("Transakce byla upravena", "success");
    },
    [showToast]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      setTransactions((prev) =>
        prev.filter(
          (tx: Transaction) => tx.id !== id && tx.parent_transaction_id !== id
        )
      );

      const sb = getSupabaseClient();
      const activePair = stateRef.current.pairing;
      if (sb && activePair) {
        await sb
          .from("transactions")
          .delete()
          .eq("id", id)
          .eq("room_code", activePair.roomKey);
        setLastSyncedAt(new Date().toISOString());
      }

      showToast("Transakce byla smazána", "info");
    },
    [showToast]
  );

  // ========================
  // Standing Orders CRUD
  // ========================
  const addStandingOrder = useCallback(
    async (input: {
      title: string;
      amount: number;
      day_of_month: number;
      type: StandingOrderType;
      account_id: string;
      to_account_id?: string | null;
      category: string;
      start_date: string;
      is_active?: boolean;
    }) => {
      const now = new Date().toISOString();
      const newOrder: StandingOrder = {
        id: generateUuid(),
        title: input.title.trim(),
        amount: roundCzk(input.amount),
        day_of_month: Math.min(31, Math.max(1, Math.round(input.day_of_month))),
        type: input.type,
        account_id: input.account_id,
        to_account_id:
          input.type === "transfer" ? (input.to_account_id ?? null) : null,
        category: input.category,
        is_active: input.is_active ?? true,
        start_date: input.start_date,
        last_executed_month: null,
        created_at: now,
        updated_at: now,
      };

      const nextOrders = [...stateRef.current.standingOrders, newOrder];
      setStandingOrders(nextOrders);

      const sb = getSupabaseClient();
      const activePair = stateRef.current.pairing;
      if (sb && activePair) {
        const { error } = await sb
          .from("standing_orders")
          .insert({ ...newOrder, room_code: activePair.roomKey });
        if (error) setSyncError(error.message);
        else setLastSyncedAt(now);
      }

      showToast(`Trvalá platba „${newOrder.title}“ byla přidána`, "success");

      await applyCatchUp(
        stateRef.current.accounts,
        stateRef.current.transactions,
        nextOrders,
        stateRef.current.settings,
        activePair,
        true
      );
    },
    [applyCatchUp, showToast]
  );

  const updateStandingOrder = useCallback(
    async (
      id: string,
      patch: Partial<Omit<StandingOrder, "id" | "created_at">>
    ) => {
      const now = new Date().toISOString();
      setStandingOrders((prev) =>
        prev.map((o: StandingOrder) =>
          o.id === id
            ? {
                ...o,
                ...patch,
                amount:
                  patch.amount !== undefined ? roundCzk(patch.amount) : o.amount,
                updated_at: now,
              }
            : o
        )
      );

      const sb = getSupabaseClient();
      const activePair = stateRef.current.pairing;
      if (sb && activePair) {
        await sb
          .from("standing_orders")
          .update({ ...patch, updated_at: now })
          .eq("id", id)
          .eq("room_code", activePair.roomKey);
        setLastSyncedAt(now);
      }
    },
    []
  );

  const deleteStandingOrder = useCallback(
    async (id: string) => {
      setStandingOrders((prev) =>
        prev.filter((o: StandingOrder) => o.id !== id)
      );

      const sb = getSupabaseClient();
      const activePair = stateRef.current.pairing;
      if (sb && activePair) {
        await sb
          .from("standing_orders")
          .delete()
          .eq("id", id)
          .eq("room_code", activePair.roomKey);
        setLastSyncedAt(new Date().toISOString());
      }

      showToast("Trvalá platba byla smazána", "info");
    },
    [showToast]
  );

  // ========================
  // Settings & Catch-Up
  // ========================
  const updateSettings = useCallback(async (patch: Partial<RoomSettings>) => {
    const nextSettings = { ...stateRef.current.settings, ...patch };
    setSettings(nextSettings);

    const sb = getSupabaseClient();
    const activePair = stateRef.current.pairing;
    if (sb && activePair) {
      await sb
        .from("rooms")
        .update({
          ...patch,
          updated_at: new Date().toISOString(),
        })
        .eq("room_code", activePair.roomKey);
      setLastSyncedAt(new Date().toISOString());
    }
  }, []);

  const runManualCatchUp = useCallback(async () => {
    const cur = stateRef.current;
    const count = await applyCatchUp(
      cur.accounts,
      cur.transactions,
      cur.standingOrders,
      cur.settings,
      cur.pairing,
      true
    );
    if (count === 0) {
      showToast("Všechny trvalé platby i úroky jsou aktuální", "info");
    }
    return count;
  }, [applyCatchUp, showToast]);

  // ========================
  // Cloud Sync Room Pairing
  // ========================
  const createCloudRoom = useCallback(
    async (code: string, pin: string): Promise<boolean> => {
      if (!isSupabaseAvailable()) {
        showToast(
          "Nastavte Supabase URL a Anon Key v sekci Supabase Project Credentials",
          "error"
        );
        return false;
      }
      const roomKey = buildRoomKey(code, pin);
      const newPairing: RoomPairing = {
        code: code.trim().toUpperCase(),
        pin: pin.trim(),
        roomKey,
      };

      const cur = stateRef.current;
      const ok = await pushFullRoomToSupabase(newPairing, {
        settings: cur.settings,
        accounts: cur.accounts,
        transactions: cur.transactions,
        standingOrders: cur.standingOrders,
      });

      if (ok) {
        setPairing(newPairing);
        window.localStorage.setItem(
          STORAGE_PAIRING_KEY,
          JSON.stringify(newPairing)
        );
        showToast(
          `Profil ${newPairing.code} byl vytvořen a synchronizován`,
          "success"
        );
      }
      return ok;
    },
    [pushFullRoomToSupabase, showToast]
  );

  const joinCloudRoom = useCallback(
    async (code: string, pin: string): Promise<boolean> => {
      if (!isSupabaseAvailable()) {
        showToast(
          "Nastavte Supabase URL a Anon Key v sekci Supabase Project Credentials",
          "error"
        );
        return false;
      }
      const roomKey = buildRoomKey(code, pin);
      const nextPairing: RoomPairing = {
        code: code.trim().toUpperCase(),
        pin: pin.trim(),
        roomKey,
      };

      const ok = await pullFromSupabase(nextPairing, true);
      if (ok) {
        setPairing(nextPairing);
        window.localStorage.setItem(
          STORAGE_PAIRING_KEY,
          JSON.stringify(nextPairing)
        );
        setPendingInvite(null);
        showToast(`Připojeno k profilu ${nextPairing.code}`, "success");
      }
      return ok;
    },
    [pullFromSupabase, showToast]
  );

  const disconnectCloudRoom = useCallback(() => {
    setPairing(null);
    setSyncStatus("local");
    setSyncError(null);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(STORAGE_PAIRING_KEY);
    }
    showToast("Odpojeno od cloudu (data zůstala v zařízení)", "info");
  }, [showToast]);

  const forceSyncNow = useCallback(async () => {
    const activePair = stateRef.current.pairing;
    if (!activePair) return;
    const ok = await pullFromSupabase(activePair, true);
    if (ok) showToast("Synchronizace dokončena", "success");
  }, [pullFromSupabase, showToast]);

  // ========================
  // JSON Backup & Demo Data
  // ========================
  const exportBackupJson = useCallback((): FinanceBackup => {
    const cur = stateRef.current;
    return {
      version: 1,
      exported_at: new Date().toISOString(),
      settings: cur.settings,
      accounts: cur.accounts,
      transactions: cur.transactions,
      standing_orders: cur.standingOrders,
    };
  }, []);

  const importBackupJson = useCallback(
    async (backup: FinanceBackup) => {
      if (
        !backup ||
        !Array.isArray(backup.accounts) ||
        !Array.isArray(backup.transactions) ||
        !Array.isArray(backup.standing_orders)
      ) {
        throw new Error("Neplatný formát JSON zálohy.");
      }

      const nextSettings: RoomSettings = {
        ...DEFAULT_SETTINGS,
        ...(backup.settings ?? {}),
      };
      const sortedTxs = sortTransactions(backup.transactions);

      setSettings(nextSettings);
      setAccounts(backup.accounts);
      setTransactions(sortedTxs);
      setStandingOrders(backup.standing_orders);

      const activePair = stateRef.current.pairing;
      if (activePair && isSupabaseAvailable()) {
        await pushFullRoomToSupabase(
          activePair,
          {
            settings: nextSettings,
            accounts: backup.accounts,
            transactions: sortedTxs,
            standingOrders: backup.standing_orders,
          },
          true
        );
      }

      await applyCatchUp(
        backup.accounts,
        sortedTxs,
        backup.standing_orders,
        nextSettings,
        activePair,
        false
      );

      showToast("Záloha byla úspěšně obnovena", "success");
    },
    [applyCatchUp, pushFullRoomToSupabase, showToast]
  );

  const loadDemoData = useCallback(async () => {
    const demo = createDemoDataset();
    const sorted = sortTransactions(demo.transactions);
    setAccounts(demo.accounts);
    setTransactions(sorted);
    setStandingOrders(demo.standingOrders);
    setSettings(demo.settings);

    const activePair = stateRef.current.pairing;
    if (activePair && isSupabaseAvailable()) {
      await pushFullRoomToSupabase(
        activePair,
        {
          settings: demo.settings,
          accounts: demo.accounts,
          transactions: sorted,
          standingOrders: demo.standingOrders,
        },
        true
      );
    }

    await applyCatchUp(
      demo.accounts,
      sorted,
      demo.standingOrders,
      demo.settings,
      activePair,
      true
    );

    showToast("Ukázková data načtena", "success");
  }, [applyCatchUp, pushFullRoomToSupabase, showToast]);

  const balances = useMemo(
    () => getAllAccountBalances(accounts, transactions),
    [accounts, transactions]
  );

  const netWorth = useMemo(
    () => getTotalNetWorth(accounts, transactions),
    [accounts, transactions]
  );

  const supabaseAvailable = supabaseConfig.source !== "none";

  const value = useMemo<FinanceContextValue>(
    () => ({
      hydrated,
      accounts,
      transactions,
      standingOrders,
      settings,
      balances,
      netWorth,
      pairing,
      pendingInvite,
      clearPendingInvite,
      syncStatus,
      syncError,
      lastSyncedAt,
      supabaseConfig,
      supabaseAvailable,
      updateSupabaseCredentials,
      resetSupabaseCredentials,
      toast,
      showToast,
      addAccount,
      updateAccount,
      deleteAccount,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      addStandingOrder,
      updateStandingOrder,
      deleteStandingOrder,
      updateSettings,
      runManualCatchUp,
      createCloudRoom,
      joinCloudRoom,
      disconnectCloudRoom,
      forceSyncNow,
      exportBackupJson,
      importBackupJson,
      loadDemoData,
    }),
    [
      hydrated,
      accounts,
      transactions,
      standingOrders,
      settings,
      balances,
      netWorth,
      pairing,
      pendingInvite,
      clearPendingInvite,
      syncStatus,
      syncError,
      lastSyncedAt,
      supabaseConfig,
      supabaseAvailable,
      updateSupabaseCredentials,
      resetSupabaseCredentials,
      toast,
      showToast,
      addAccount,
      updateAccount,
      deleteAccount,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      addStandingOrder,
      updateStandingOrder,
      deleteStandingOrder,
      updateSettings,
      runManualCatchUp,
      createCloudRoom,
      joinCloudRoom,
      disconnectCloudRoom,
      forceSyncNow,
      exportBackupJson,
      importBackupJson,
      loadDemoData,
    ]
  );

  return (
    <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>
  );
}

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) {
    throw new Error("useFinance must be used inside FinanceProvider");
  }
  return ctx;
}
