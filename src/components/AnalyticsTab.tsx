"use client";

import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, PiggyBank, TrendingDown, TrendingUp } from "lucide-react";
import { getCategoryColor } from "@/lib/constants";
import {
  formatCzk,
  formatMonthTitle,
  formatShortMonth,
  getNextYearMonth,
  getPrevYearMonth,
  getTodayDateString,
  parseDateParts,
  roundCzk,
  toYearMonth,
} from "@/lib/format";
import { useFinance } from "@/context/FinanceContext";
import { CategoryIcon } from "./CategoryIcon";

export function AnalyticsTab() {
  const { transactions } = useFinance();

  const todayParts = parseDateParts(getTodayDateString());
  const [viewYear, setViewYear] = useState(todayParts.year);
  const [viewMonth, setViewMonth] = useState(todayParts.month);
  const [chartKind, setChartKind] = useState<"expense" | "income">("expense");

  const activeYM = toYearMonth(viewYear, viewMonth);

  const monthStats = useMemo(() => {
    let totalIncome = 0;
    let totalExpense = 0;
    let roundUpSaved = 0;
    let interestEarned = 0;

    const expenseByCat = new Map<string, { amount: number; count: number }>();
    const incomeByCat = new Map<string, { amount: number; count: number }>();

    for (const tx of transactions) {
      if (!tx.date.startsWith(activeYM)) continue;

      if (tx.type === "income") {
        totalIncome += tx.amount;
        if (tx.category === "Úroky") interestEarned += tx.amount;
        const cur = incomeByCat.get(tx.category) ?? { amount: 0, count: 0 };
        incomeByCat.set(tx.category, {
          amount: roundCzk(cur.amount + tx.amount),
          count: cur.count + 1,
        });
      } else if (tx.type === "expense") {
        totalExpense += tx.amount;
        const cur = expenseByCat.get(tx.category) ?? { amount: 0, count: 0 };
        expenseByCat.set(tx.category, {
          amount: roundCzk(cur.amount + tx.amount),
          count: cur.count + 1,
        });
      } else if (tx.type === "transfer" && tx.is_round_up) {
        roundUpSaved += tx.amount;
      }
    }

    const toSortedList = (m: Map<string, { amount: number; count: number }>) =>
      Array.from(m.entries())
        .map(([category, info]) => ({
          category,
          amount: info.amount,
          count: info.count,
          color: getCategoryColor(category),
        }))
        .sort((a, b) => b.amount - a.amount);

    return {
      totalIncome: roundCzk(totalIncome),
      totalExpense: roundCzk(totalExpense),
      netBalance: roundCzk(totalIncome - totalExpense),
      roundUpSaved: roundCzk(roundUpSaved),
      interestEarned: roundCzk(interestEarned),
      expenseBreakdown: toSortedList(expenseByCat),
      incomeBreakdown: toSortedList(incomeByCat),
    };
  }, [transactions, activeYM]);

  // Last 6 months trend ending at (viewYear, viewMonth)
  const sixMonthSeries = useMemo(() => {
    const months: { year: number; month: number; ym: string }[] = [];
    let cur = { year: viewYear, month: viewMonth };
    for (let i = 0; i < 6; i++) {
      months.unshift({
        year: cur.year,
        month: cur.month,
        ym: toYearMonth(cur.year, cur.month),
      });
      cur = getPrevYearMonth(cur.year, cur.month);
    }

    return months.map((m) => {
      let inc = 0;
      let exp = 0;
      for (const tx of transactions) {
        if (!tx.date.startsWith(m.ym)) continue;
        if (tx.type === "income") inc += tx.amount;
        else if (tx.type === "expense") exp += tx.amount;
      }
      return {
        label: formatShortMonth(m.month),
        ym: m.ym,
        income: roundCzk(inc),
        expense: roundCzk(exp),
      };
    });
  }, [transactions, viewYear, viewMonth]);

  const maxBarValue = useMemo(() => {
    const m = Math.max(
      1,
      ...sixMonthSeries.flatMap((d) => [d.income, d.expense])
    );
    return m;
  }, [sixMonthSeries]);

  const activeList =
    chartKind === "expense"
      ? monthStats.expenseBreakdown
      : monthStats.incomeBreakdown;
  const activeTotal =
    chartKind === "expense" ? monthStats.totalExpense : monthStats.totalIncome;

  // Build SVG Donut arcs
  const donutRadius = 64;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutSegments = useMemo(() => {
    let offset = 0;
    return activeList.map((item) => {
      const ratio = activeTotal > 0 ? item.amount / activeTotal : 0;
      const length = ratio * donutCircumference;
      const seg = {
        ...item,
        ratio,
        dashArray: `${Math.max(0, length - 2)} ${donutCircumference}`,
        dashOffset: -offset,
      };
      offset += length;
      return seg;
    });
  }, [activeList, activeTotal, donutCircumference]);

  const goPrevMonth = () => {
    const p = getPrevYearMonth(viewYear, viewMonth);
    setViewYear(p.year);
    setViewMonth(p.month);
  };

  const goNextMonth = () => {
    const n = getNextYearMonth(viewYear, viewMonth);
    setViewYear(n.year);
    setViewMonth(n.month);
  };

  return (
    <div className="space-y-5">
      {/* Month Navigator */}
      <div className="flex items-center justify-between rounded-[22px] bg-white px-3 py-2.5 shadow-sm dark:bg-[#1C1C1E]">
        <button
          type="button"
          onClick={goPrevMonth}
          aria-label="Předchozí měsíc"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition active:scale-95 dark:bg-[#2C2C2E] dark:text-zinc-200"
        >
          <ChevronLeft size={19} />
        </button>
        <div className="text-[16px] font-semibold text-slate-900 dark:text-white">
          {formatMonthTitle(viewYear, viewMonth)}
        </div>
        <button
          type="button"
          onClick={goNextMonth}
          aria-label="Další měsíc"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition active:scale-95 dark:bg-[#2C2C2E] dark:text-zinc-200"
        >
          <ChevronRight size={19} />
        </button>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-[22px] bg-white p-4 shadow-sm dark:bg-[#1C1C1E]">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-zinc-400">
            <TrendingUp size={14} className="text-[#34C759]" />
            Příjmy
          </div>
          <div className="mt-1 text-[20px] font-bold tabular-nums text-[#34C759] dark:text-[#30D158]">
            +{formatCzk(monthStats.totalIncome)}
          </div>
        </div>

        <div className="rounded-[22px] bg-white p-4 shadow-sm dark:bg-[#1C1C1E]">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-zinc-400">
            <TrendingDown size={14} className="text-[#FF3B30]" />
            Výdaje
          </div>
          <div className="mt-1 text-[20px] font-bold tabular-nums text-[#FF3B30] dark:text-[#FF453A]">
            −{formatCzk(monthStats.totalExpense)}
          </div>
        </div>

        <div className="col-span-2 flex items-center justify-between rounded-[22px] bg-white px-4 py-3.5 shadow-sm dark:bg-[#1C1C1E]">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Měsíční bilance (Příjmy − Výdaje)
            </div>
            <div
              className={`mt-0.5 text-[22px] font-bold tabular-nums ${
                monthStats.netBalance >= 0
                  ? "text-[#34C759] dark:text-[#30D158]"
                  : "text-[#FF3B30] dark:text-[#FF453A]"
              }`}
            >
              {formatCzk(monthStats.netBalance, { showSign: true })}
            </div>
          </div>

          <div className="text-right">
            <div className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <PiggyBank size={13} />
              Spořím: {formatCzk(monthStats.roundUpSaved)}
            </div>
            {monthStats.interestEarned > 0 && (
              <div className="mt-1 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                Úroky: +{formatCzk(monthStats.interestEarned)}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Category Breakdown with Donut SVG + Progress Bars */}
      <section className="rounded-[24px] bg-white p-5 shadow-sm dark:bg-[#1C1C1E]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[16px] font-semibold text-slate-900 dark:text-white">
            Rozdělení kategorií
          </h2>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-0.5 dark:bg-[#2C2C2E]">
            <button
              type="button"
              onClick={() => setChartKind("expense")}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                chartKind === "expense"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-[#3A3A3C] dark:text-white"
                  : "text-slate-500 dark:text-zinc-400"
              }`}
            >
              Výdaje
            </button>
            <button
              type="button"
              onClick={() => setChartKind("income")}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                chartKind === "income"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-[#3A3A3C] dark:text-white"
                  : "text-slate-500 dark:text-zinc-400"
              }`}
            >
              Příjmy
            </button>
          </div>
        </div>

        {activeList.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-zinc-400">
            V tomto měsíci nejsou žádné{" "}
            {chartKind === "expense" ? "výdaje" : "příjmy"}.
          </div>
        ) : (
          <div className="space-y-5">
            {/* Donut SVG */}
            <div className="flex justify-center">
              <div className="relative h-44 w-44">
                <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
                  <circle
                    cx="80"
                    cy="80"
                    r={donutRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="18"
                    className="text-slate-100 dark:text-zinc-800"
                  />
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.category}
                      cx="80"
                      cy="80"
                      r={donutRadius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="18"
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                      strokeLinecap="butt"
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                    Celkem
                  </span>
                  <span className="mt-0.5 text-[16px] font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatCzk(activeTotal)}
                  </span>
                </div>
              </div>
            </div>

            {/* Category Progress Bars */}
            <div className="space-y-3.5">
              {activeList.map((item) => {
                const pct =
                  activeTotal > 0 ? Math.round((item.amount / activeTotal) * 100) : 0;
                return (
                  <div key={item.category} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-7 w-7 items-center justify-center rounded-xl text-white"
                          style={{ backgroundColor: item.color }}
                        >
                          <CategoryIcon category={item.category} size={14} />
                        </span>
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {item.category}
                          </div>
                          <div className="text-[11px] text-slate-400 dark:text-zinc-500">
                            {item.count}× · {pct} %
                          </div>
                        </div>
                      </div>
                      <div className="font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatCzk(item.amount)}
                      </div>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.max(3, pct)}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 6-Month Cashflow Comparison */}
      <section className="rounded-[24px] bg-white p-5 shadow-sm dark:bg-[#1C1C1E]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[16px] font-semibold text-slate-900 dark:text-white">
            Vývoj za posledních 6 měsíců
          </h2>
          <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#34C759]" />
              Příjmy
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#FF3B30]" />
              Výdaje
            </span>
          </div>
        </div>

        <div className="grid h-40 grid-cols-6 items-end gap-2 pt-4">
          {sixMonthSeries.map((bar) => {
            const incH = Math.round((bar.income / maxBarValue) * 100);
            const expH = Math.round((bar.expense / maxBarValue) * 100);
            const isActive = bar.ym === activeYM;
            return (
              <div
                key={bar.ym}
                className="flex h-full flex-col items-center justify-end gap-1.5"
              >
                <div className="flex h-28 w-full items-end justify-center gap-1">
                  <div
                    title={`Příjmy: ${formatCzk(bar.income)}`}
                    className="w-2.5 rounded-t-md bg-[#34C759] transition-all duration-500 sm:w-3.5"
                    style={{ height: `${bar.income > 0 ? Math.max(6, incH) : 2}%` }}
                  />
                  <div
                    title={`Výdaje: ${formatCzk(bar.expense)}`}
                    className="w-2.5 rounded-t-md bg-[#FF3B30] transition-all duration-500 sm:w-3.5"
                    style={{ height: `${bar.expense > 0 ? Math.max(6, expH) : 2}%` }}
                  />
                </div>
                <span
                  className={`text-[11px] font-semibold ${
                    isActive
                      ? "text-[#007AFF] dark:text-[#0A84FF]"
                      : "text-slate-400 dark:text-zinc-500"
                  }`}
                >
                  {bar.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
