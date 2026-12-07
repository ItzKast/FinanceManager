"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Cloud,
  CloudOff,
  PiggyBank,
  Plus,
  Search,
  Sparkles,
  Wallet,
} from "lucide-react";
import type { Account, Transaction, TransactionType } from "@/types/finance";
import { ACCOUNT_TYPE_LABELS } from "@/lib/constants";
import { estimateCurrentMonthInterest } from "@/lib/finance";
import {
  formatCzechDateHeading,
  formatCzk,
  getTodayDateString,
  parseDateParts,
  toYearMonth,
} from "@/lib/format";
import { useFinance } from "@/context/FinanceContext";
import { AccountTypeIcon, CategoryBadge } from "./CategoryIcon";

interface DashboardTabProps {
  onOpenNewAccount: () => void;
  onEditAccount: (acc: Account) => void;
  onOpenNewTransaction: (defaultType?: TransactionType) => void;
  onEditTransaction: (tx: Transaction) => void;
}

export function DashboardTab({
  onOpenNewAccount,
  onEditAccount,
  onOpenNewTransaction,
  onEditTransaction,
}: DashboardTabProps) {
  const {
    accounts,
    transactions,
    balances,
    netWorth,
    settings,
    pairing,
    syncStatus,
    loadDemoData,
  } = useFinance();

  const [selectedAccountId, setSelectedAccountId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showAllTx, setShowAllTx] = useState(false);

  const today = getTodayDateString();
  const { year: curYear, month: curMonth } = parseDateParts(today);
  const currentYearMonth = toYearMonth(curYear, curMonth);

  const accountNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const a of accounts) map[a.id] = a.name;
    return map;
  }, [accounts]);

  // Current month cashflow summary
  const monthlySummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of transactions) {
      if (!tx.date.startsWith(currentYearMonth)) continue;
      if (tx.type === "income") income += tx.amount;
      if (tx.type === "expense") expense += tx.amount;
    }
    return { income, expense };
  }, [transactions, currentYearMonth]);

  // Filtered & date-grouped transactions
  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (
        selectedAccountId !== "all" &&
        tx.account_id !== selectedAccountId &&
        tx.to_account_id !== selectedAccountId
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${tx.note} ${tx.category} ${accountNameMap[tx.account_id] ?? ""} ${tx.to_account_id ? accountNameMap[tx.to_account_id] ?? "" : ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, selectedAccountId, searchQuery, accountNameMap]);

  const visibleTransactions = showAllTx
    ? filteredTransactions
    : filteredTransactions.slice(0, 30);

  const groupedTransactions = useMemo(() => {
    const groups: { date: string; items: Transaction[] }[] = [];
    for (const tx of visibleTransactions) {
      const last = groups[groups.length - 1];
      if (last && last.date === tx.date) {
        last.items.push(tx);
      } else {
        groups.push({ date: tx.date, items: [tx] });
      }
    }
    return groups;
  }, [visibleTransactions]);

  return (
    <div className="space-y-5">
      {/* Prominent Net Worth Hero Card */}
      <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0A84FF] via-[#0066E0] to-[#4F46E5] p-5 text-white shadow-lg shadow-blue-500/20 dark:shadow-blue-950/50">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 -left-10 h-36 w-36 rounded-full bg-indigo-300/20 blur-2xl" />

        <div className="relative flex items-center justify-between">
          <span className="text-[13px] font-medium uppercase tracking-wider text-white/80">
            Celkový zůstatek
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium backdrop-blur-md">
            {pairing && syncStatus === "synced" ? (
              <>
                <Cloud size={12} />
                {pairing.code}
              </>
            ) : (
              <>
                <CloudOff size={12} />
                Lokální režim
              </>
            )}
          </span>
        </div>

        <div className="relative mt-2 text-[36px] font-bold leading-tight tracking-tight tabular-nums sm:text-[42px]">
          {formatCzk(netWorth)}
        </div>

        <div className="relative mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-white/15 px-3.5 py-2.5 backdrop-blur-md">
            <div className="flex items-center gap-1 text-[11px] font-medium text-white/80">
              <ArrowDownLeft size={13} className="text-emerald-300" />
              Příjmy tento měsíc
            </div>
            <div className="mt-0.5 text-[15px] font-semibold tabular-nums">
              +{formatCzk(monthlySummary.income)}
            </div>
          </div>
          <div className="rounded-2xl bg-white/15 px-3.5 py-2.5 backdrop-blur-md">
            <div className="flex items-center gap-1 text-[11px] font-medium text-white/80">
              <ArrowUpRight size={13} className="text-rose-200" />
              Výdaje tento měsíc
            </div>
            <div className="mt-0.5 text-[15px] font-semibold tabular-nums">
              −{formatCzk(monthlySummary.expense)}
            </div>
          </div>
        </div>

        <div className="relative mt-4 flex gap-2.5">
          <button
            type="button"
            onClick={() => onOpenNewTransaction("expense")}
            disabled={accounts.length === 0}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-white px-4 py-2.5 text-[14px] font-semibold text-slate-900 shadow-sm transition active:scale-[0.98] disabled:opacity-60"
          >
            <Plus size={17} strokeWidth={2.5} />
            Nová platba
          </button>
          <button
            type="button"
            onClick={() => onOpenNewTransaction("transfer")}
            disabled={accounts.length < 2}
            className="rounded-2xl bg-white/20 px-4 py-2.5 text-[14px] font-semibold text-white backdrop-blur-md transition active:scale-[0.98] disabled:opacity-45"
          >
            Převod
          </button>
        </div>
      </section>

      {/* Accounts Section */}
      <section>
        <div className="mb-2.5 flex items-center justify-between px-1">
          <h2 className="text-[17px] font-semibold tracking-tight text-slate-900 dark:text-white">
            Účty ({accounts.length})
          </h2>
          <button
            type="button"
            onClick={onOpenNewAccount}
            className="inline-flex items-center gap-1 text-[14px] font-semibold text-[#007AFF] active:opacity-70 dark:text-[#0A84FF]"
          >
            <Plus size={16} />
            Přidat účet
          </button>
        </div>

        {accounts.length === 0 ? (
          <div className="rounded-[24px] bg-white p-6 text-center shadow-sm dark:bg-[#1C1C1E]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#007AFF] dark:bg-blue-950/50 dark:text-[#0A84FF]">
              <Wallet size={24} />
            </div>
            <h3 className="mt-3 text-[16px] font-semibold text-slate-900 dark:text-white">
              Začněte přidáním účtu
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
              Vytvořte si běžný účet, spořící účet s úrokem nebo peněženku, nebo
              vyzkoušejte připravená ukázková data.
            </p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={onOpenNewAccount}
                className="rounded-2xl bg-[#007AFF] px-5 py-2.5 text-sm font-semibold text-white transition active:scale-[0.98]"
              >
                + Vytvořit první účet
              </button>
              <button
                type="button"
                onClick={() => void loadDemoData()}
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 px-5 py-2.5 text-sm font-semibold text-slate-800 transition active:scale-[0.98] dark:bg-[#2C2C2E] dark:text-zinc-200"
              >
                <Sparkles size={15} />
                Načíst ukázková data
              </button>
            </div>
          </div>
        ) : (
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 lg:grid-cols-3">
            {accounts.map((acc) => {
              const bal = balances[acc.id] ?? 0;
              const isDefaultSavings =
                settings.default_savings_account_id === acc.id;
              const interestEst =
                acc.type === "savings" && acc.interest_rate
                  ? estimateCurrentMonthInterest(acc, transactions, today)
                  : null;

              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => onEditAccount(acc)}
                  className="flex min-w-[230px] snap-start flex-col justify-between rounded-[22px] bg-white p-4 text-left shadow-sm transition active:scale-[0.98] dark:bg-[#1C1C1E] md:min-w-0"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-sm"
                      style={{ backgroundColor: acc.color }}
                    >
                      <AccountTypeIcon type={acc.type} size={19} />
                    </div>

                    <div className="flex flex-wrap justify-end gap-1">
                      {acc.type === "savings" && acc.interest_rate ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {acc.interest_rate.toLocaleString("cs-CZ")} % p.a.
                        </span>
                      ) : null}
                      {isDefaultSavings && (
                        <span
                          title="Cílový účet pro Platím a spořím"
                          className="inline-flex items-center gap-0.5 rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-[#007AFF] dark:bg-blue-950/60 dark:text-[#0A84FF]"
                        >
                          <PiggyBank size={11} />
                          Spořím
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="truncate text-[14px] font-medium text-slate-500 dark:text-zinc-400">
                      {acc.name}
                    </div>
                    <div className="mt-0.5 text-[21px] font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
                      {formatCzk(bal)}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400 dark:text-zinc-500">
                      <span>{ACCOUNT_TYPE_LABELS[acc.type]}</span>
                      {interestEst && interestEst.projectedMonthNet > 0 && (
                        <span className="font-medium text-emerald-600 dark:text-emerald-400">
                          ~+{formatCzk(interestEst.projectedMonthNet)} / měs.
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Transactions Section */}
      {accounts.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[17px] font-semibold tracking-tight text-slate-900 dark:text-white">
              Poslední transakce
            </h2>
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              {filteredTransactions.length} záznamů
            </span>
          </div>

          {/* Search & Account Filter Pills */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Hledat transakce, kategorie, poznámky..."
                className="w-full rounded-2xl bg-white py-2.5 pl-10 pr-4 text-[15px] text-slate-900 shadow-sm outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-[#007AFF] dark:bg-[#1C1C1E] dark:text-white dark:placeholder:text-zinc-500"
              />
            </div>

            {accounts.length > 1 && (
              <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
                <button
                  type="button"
                  onClick={() => setSelectedAccountId("all")}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    selectedAccountId === "all"
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "bg-white text-slate-600 dark:bg-[#1C1C1E] dark:text-zinc-300"
                  }`}
                >
                  Všechny účty
                </button>
                {accounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setSelectedAccountId(acc.id)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      selectedAccountId === acc.id
                        ? "bg-[#007AFF] text-white"
                        : "bg-white text-slate-600 dark:bg-[#1C1C1E] dark:text-zinc-300"
                    }`}
                  >
                    {acc.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {groupedTransactions.length === 0 ? (
            <div className="rounded-[22px] bg-white p-6 text-center text-sm text-slate-500 shadow-sm dark:bg-[#1C1C1E] dark:text-zinc-400">
              Zatím zde nejsou žádné transakce. Klepněte na tlačítko + a přidejte
              první platbu.
            </div>
          ) : (
            <div className="space-y-4">
              {groupedTransactions.map((group) => (
                <div key={group.date}>
                  <div className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    {formatCzechDateHeading(group.date)}
                  </div>
                  <div className="divide-y divide-slate-100 overflow-hidden rounded-[22px] bg-white shadow-sm dark:divide-zinc-800/80 dark:bg-[#1C1C1E]">
                    {group.items.map((tx) => {
                      const fromName = accountNameMap[tx.account_id] ?? "Účet";
                      const toName = tx.to_account_id
                        ? accountNameMap[tx.to_account_id] ?? "Účet"
                        : "";
                      const subtitle =
                        tx.type === "transfer"
                          ? `${fromName} → ${toName}`
                          : `${tx.category} · ${fromName}`;

                      const amountClass =
                        tx.type === "income"
                          ? "text-[#34C759] dark:text-[#30D158]"
                          : tx.type === "expense"
                            ? "text-slate-900 dark:text-white"
                            : tx.is_round_up
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-[#5856D6] dark:text-indigo-400";

                      const formattedAmount =
                        tx.type === "income"
                          ? `+${formatCzk(tx.amount)}`
                          : tx.type === "expense"
                            ? `−${formatCzk(tx.amount)}`
                            : formatCzk(tx.amount);

                      return (
                        <button
                          key={tx.id}
                          type="button"
                          onClick={() => onEditTransaction(tx)}
                          className="flex w-full items-center gap-3 px-4 py-3 text-left transition active:bg-slate-50 dark:active:bg-zinc-800/70"
                        >
                          <CategoryBadge
                            category={tx.category}
                            isTransfer={tx.type === "transfer"}
                            isRoundUp={tx.is_round_up}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-[15px] font-semibold text-slate-900 dark:text-white">
                                {tx.note ||
                                  (tx.type === "transfer"
                                    ? "Převod mezi účty"
                                    : tx.category)}
                              </span>
                              {tx.is_round_up && (
                                <span className="shrink-0 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                                  Spořím
                                </span>
                              )}
                            </div>
                            <div className="truncate text-xs text-slate-500 dark:text-zinc-400">
                              {subtitle}
                            </div>
                          </div>
                          <div
                            className={`shrink-0 text-right text-[15px] font-semibold tabular-nums ${amountClass}`}
                          >
                            {formattedAmount}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {filteredTransactions.length > 30 && (
                <button
                  type="button"
                  onClick={() => setShowAllTx((v) => !v)}
                  className="w-full rounded-2xl bg-white py-3 text-sm font-semibold text-[#007AFF] shadow-sm dark:bg-[#1C1C1E] dark:text-[#0A84FF]"
                >
                  {showAllTx
                    ? "Zobrazit méně"
                    : `Zobrazit všechny transakce (${filteredTransactions.length})`}
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
