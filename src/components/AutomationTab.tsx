"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  CalendarClock,
  Percent,
  PiggyBank,
  Plus,
  RefreshCw,
} from "lucide-react";
import type { StandingOrder } from "@/types/finance";
import { calculateRoundUpSave, estimateCurrentMonthInterest } from "@/lib/finance";
import {
  formatCzechDateShort,
  formatCzk,
  getNextYearMonth,
  getTodayDateString,
  parseDateParts,
} from "@/lib/format";
import { useFinance } from "@/context/FinanceContext";

interface AutomationTabProps {
  onOpenNewStandingOrder: () => void;
  onEditStandingOrder: (order: StandingOrder) => void;
}

export function AutomationTab({
  onOpenNewStandingOrder,
  onEditStandingOrder,
}: AutomationTabProps) {
  const {
    accounts,
    transactions,
    standingOrders,
    settings,
    balances,
    updateSettings,
    updateStandingOrder,
    runManualCatchUp,
  } = useFinance();

  const [checkingCatchUp, setCheckingCatchUp] = useState(false);

  const today = getTodayDateString();
  const { year, month } = parseDateParts(today);
  const nextMonth = getNextYearMonth(year, month);
  const nextPayoutDate = `1. ${nextMonth.month}. ${nextMonth.year}`;

  const savingsAccounts = useMemo(
    () => accounts.filter((a) => a.type === "savings"),
    [accounts]
  );

  const accountNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const a of accounts) map[a.id] = a.name;
    return map;
  }, [accounts]);

  const handleManualCheck = async () => {
    setCheckingCatchUp(true);
    try {
      await runManualCatchUp();
    } finally {
      setCheckingCatchUp(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. Platím a spořím Settings */}
      <section className="rounded-[24px] bg-white p-5 shadow-sm dark:bg-[#1C1C1E]">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#34C759] text-white shadow-sm">
            <PiggyBank size={20} />
          </div>
          <div>
            <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white">
              Platím a spořím
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Zaokrouhlení nahoru na 10 Kč + 10 Kč navíc z každého výdaje
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Výchozí spořící účet
            </label>
            <select
              value={settings.default_savings_account_id ?? ""}
              onChange={(e) =>
                void updateSettings({
                  default_savings_account_id: e.target.value || null,
                })
              }
              className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 text-[15px] text-slate-900 outline-none focus:ring-2 focus:ring-[#34C759] dark:bg-[#2C2C2E] dark:text-white"
            >
              <option value="">— Nevypnuto / Vyberte účet —</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({formatCzk(balances[acc.id] ?? 0)})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-3.5 py-3 dark:bg-[#2C2C2E]">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Zapnout automaticky u nových výdajů
              </div>
              <div className="text-xs text-slate-500 dark:text-zinc-400">
                Při přidání platby lze přepínač kdykoliv upravit
              </div>
            </div>
            <label className="relative inline-flex cursor-pointer items-center">
              <input
                type="checkbox"
                checked={settings.round_up_default_enabled}
                onChange={(e) =>
                  void updateSettings({
                    round_up_default_enabled: e.target.checked,
                  })
                }
                className="peer sr-only"
              />
              <div className="h-7 w-12 rounded-full bg-slate-300 transition after:absolute after:left-[2px] after:top-[2px] after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition-all peer-checked:bg-[#34C759] peer-checked:after:translate-x-5 dark:bg-zinc-700" />
            </label>
          </div>

          {/* Exact Math Examples */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-emerald-50/80 p-3 dark:bg-emerald-950/30">
              <div className="font-medium text-slate-600 dark:text-zinc-400">
                Výdaj 143 Kč
              </div>
              <div className="mt-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                → +{formatCzk(calculateRoundUpSave(143))} na spoření
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                (7 Kč zaokrouhlení + 10 Kč)
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50/80 p-3 dark:bg-emerald-950/30">
              <div className="font-medium text-slate-600 dark:text-zinc-400">
                Výdaj 150 Kč
              </div>
              <div className="mt-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                → +{formatCzk(calculateRoundUpSave(150))} na spoření
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                (0 Kč zaokrouhlení + 10 Kč)
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Automated Monthly Savings Interest */}
      <section className="rounded-[24px] bg-white p-5 shadow-sm dark:bg-[#1C1C1E]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#00C7BE] text-white shadow-sm">
              <Percent size={20} />
            </div>
            <div>
              <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white">
                Úročení spoření
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Denní úročení · výplata 1. dne v měsíci po 15% dani
              </p>
            </div>
          </div>
        </div>

        {savingsAccounts.length === 0 ? (
          <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-center text-xs text-slate-500 dark:bg-[#2C2C2E] dark:text-zinc-400">
            Zatím nemáte žádný účet typu „Spořící účet“. Vytvořte jej na Přehledu
            a zadejte sazbu % p.a.
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {savingsAccounts.map((acc) => {
              const est = estimateCurrentMonthInterest(acc, transactions, today);
              return (
                <div
                  key={acc.id}
                  className="rounded-2xl bg-slate-50 p-3.5 dark:bg-[#2C2C2E]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {acc.name}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                      {acc.interest_rate
                        ? `${acc.interest_rate.toLocaleString("cs-CZ")} % p.a.`
                        : "0 % p.a."}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500 dark:text-zinc-400">
                        Naskočilo tento měsíc (čisté):
                      </span>
                      <div className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        +{formatCzk(est.accruedToDateNet, { forceDecimals: true })}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-500 dark:text-zinc-400">
                        Odhad k {nextPayoutDate}:
                      </span>
                      <div className="font-semibold tabular-nums text-slate-900 dark:text-white">
                        ~+{formatCzk(est.projectedMonthNet, { forceDecimals: true })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs dark:border-zinc-800">
          <span className="text-slate-500 dark:text-zinc-400">
            Poslední zpracování:{" "}
            <strong className="text-slate-700 dark:text-zinc-200">
              {settings.last_processed_date
                ? formatCzechDateShort(settings.last_processed_date)
                : "Dnes"}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => void handleManualCheck()}
            disabled={checkingCatchUp}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 font-semibold text-[#007AFF] transition active:scale-95 dark:bg-[#2C2C2E] dark:text-[#0A84FF]"
          >
            <RefreshCw
              size={13}
              className={checkingCatchUp ? "animate-spin" : ""}
            />
            Zkontrolovat nyní
          </button>
        </div>
      </section>

      {/* 3. Standing Orders (Trvalé platby) */}
      <section className="rounded-[24px] bg-white p-5 shadow-sm dark:bg-[#1C1C1E]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#5856D6] text-white shadow-sm">
              <CalendarClock size={20} />
            </div>
            <div>
              <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white">
                Trvalé platby
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Automatické měsíční výdaje a převody
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenNewStandingOrder}
            disabled={accounts.length === 0}
            className="inline-flex items-center gap-1 rounded-xl bg-[#007AFF] px-3 py-2 text-xs font-semibold text-white shadow-sm transition active:scale-95 disabled:opacity-50"
          >
            <Plus size={15} />
            Přidat
          </button>
        </div>

        {standingOrders.length === 0 ? (
          <div className="mt-4 rounded-2xl bg-slate-50 p-5 text-center text-xs text-slate-500 dark:bg-[#2C2C2E] dark:text-zinc-400">
            Žádné trvalé platby. Přidejte pravidelné platby jako kolej, nájem,
            předplatné nebo měsíční odkládání na spořící účet.
          </div>
        ) : (
          <div className="mt-4 divide-y divide-slate-100 dark:divide-zinc-800">
            {standingOrders.map((order) => {
              const fromName = accountNameMap[order.account_id] ?? "Účet";
              const toName = order.to_account_id
                ? accountNameMap[order.to_account_id] ?? "Účet"
                : "";
              return (
                <div
                  key={order.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                >
                  <button
                    type="button"
                    onClick={() => onEditStandingOrder(order)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`truncate text-[15px] font-semibold ${
                          order.is_active
                            ? "text-slate-900 dark:text-white"
                            : "text-slate-400 line-through dark:text-zinc-500"
                        }`}
                      >
                        {order.title}
                      </span>
                      {order.type === "transfer" && (
                        <ArrowLeftRight
                          size={13}
                          className="shrink-0 text-[#5856D6]"
                        />
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                      Vždy {order.day_of_month}. v měsíci ·{" "}
                      {order.type === "transfer"
                        ? `${fromName} → ${toName}`
                        : `${order.category} · ${fromName}`}
                    </div>
                  </button>

                  <div className="flex items-center gap-3">
                    <span className="text-[15px] font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatCzk(order.amount)}
                    </span>
                    <label className="relative inline-flex cursor-pointer items-center">
                      <input
                        type="checkbox"
                        checked={order.is_active}
                        onChange={(e) =>
                          void updateStandingOrder(order.id, {
                            is_active: e.target.checked,
                          })
                        }
                        className="peer sr-only"
                      />
                      <div className="h-6 w-11 rounded-full bg-slate-300 transition after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-all peer-checked:bg-[#34C759] peer-checked:after:translate-x-5 dark:bg-zinc-700" />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
