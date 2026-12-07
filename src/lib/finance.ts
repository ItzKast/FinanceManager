import type { Account, Transaction } from "@/types/finance";
import {
  daysInMonth,
  formatDateParts,
  getTodayDateString,
  isoToLocalDateString,
  parseDateParts,
  roundCzk,
} from "./format";

export const WITHHOLDING_TAX_RATE = 0.15; // 15% Czech withholding tax on savings interest

/**
 * "Platím a spořím" exact rounding math:
 * Round expense UP to the nearest 10 CZK, calculate difference, and add 10 CZK on top.
 *
 * Examples:
 *  143 Kč    -> next 10 is 150 (diff 7) + 10 = 17 Kč
 *  150 Kč    -> next 10 is 150 (diff 0) + 10 = 10 Kč
 *  143.50 Kč -> next 10 is 150 (diff 6.50) + 10 = 16.50 Kč
 *
 * Uses integer arithmetic in haléře (cents) to avoid floating-point errors.
 */
export function calculateRoundUpSave(expenseAmount: number): number {
  if (!Number.isFinite(expenseAmount) || expenseAmount <= 0) return 0;
  const cents = Math.round(roundCzk(expenseAmount) * 100);
  const rem = cents % 1000; // 10 CZK = 1000 haléřů
  const diffCents = rem === 0 ? 0 : 1000 - rem;
  return (diffCents + 1000) / 100;
}

/**
 * Computes the exact balance of an account from its initial balance + all transactions.
 * Optionally restricted to transactions on or before `asOfDate` (YYYY-MM-DD).
 */
export function getAccountBalance(
  account: Account,
  transactions: Transaction[],
  asOfDate?: string
): number {
  let balance = account.initial_balance;

  for (const tx of transactions) {
    if (asOfDate && tx.date > asOfDate) continue;

    if (tx.type === "income" && tx.account_id === account.id) {
      balance += tx.amount;
    } else if (tx.type === "expense" && tx.account_id === account.id) {
      balance -= tx.amount;
    } else if (tx.type === "transfer") {
      if (tx.account_id === account.id) {
        balance -= tx.amount;
      }
      if (tx.to_account_id === account.id) {
        balance += tx.amount;
      }
    }
  }

  return roundCzk(balance);
}

/**
 * Computes balances for all accounts in a single pass.
 */
export function getAllAccountBalances(
  accounts: Account[],
  transactions: Transaction[],
  asOfDate?: string
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const acc of accounts) {
    balances[acc.id] = acc.initial_balance;
  }

  for (const tx of transactions) {
    if (asOfDate && tx.date > asOfDate) continue;

    if (tx.type === "income") {
      if (tx.account_id in balances) balances[tx.account_id] += tx.amount;
    } else if (tx.type === "expense") {
      if (tx.account_id in balances) balances[tx.account_id] -= tx.amount;
    } else if (tx.type === "transfer") {
      if (tx.account_id in balances) balances[tx.account_id] -= tx.amount;
      if (tx.to_account_id && tx.to_account_id in balances) {
        balances[tx.to_account_id] += tx.amount;
      }
    }
  }

  for (const id of Object.keys(balances)) {
    balances[id] = roundCzk(balances[id]);
  }
  return balances;
}

export function getTotalNetWorth(
  accounts: Account[],
  transactions: Transaction[]
): number {
  const map = getAllAccountBalances(accounts, transactions);
  let total = 0;
  for (const acc of accounts) {
    total += map[acc.id] ?? 0;
  }
  return roundCzk(total);
}

/**
 * Returns the effective start date from which a savings account can accrue interest:
 * the earlier of its created_at date or the earliest transaction touching it.
 */
export function getAccountEffectiveStartDate(
  account: Account,
  transactions: Transaction[]
): string {
  let start = isoToLocalDateString(account.created_at);
  for (const tx of transactions) {
    if (tx.account_id === account.id || tx.to_account_id === account.id) {
      if (tx.date < start) start = tx.date;
    }
  }
  return start;
}

/**
 * Calculates gross and net (after 15% tax) monthly interest for a specific calendar month
 * using daily balance accrual: daily_balance * (annual_rate / 100) / 365.
 */
export function calculateMonthlySavingsInterest(
  account: Account,
  transactions: Transaction[],
  year: number,
  month: number,
  upToDay?: number
): { gross: number; tax: number; net: number; accruedDays: number } {
  if (
    account.type !== "savings" ||
    account.interest_rate === null ||
    account.interest_rate <= 0
  ) {
    return { gross: 0, tax: 0, net: 0, accruedDays: 0 };
  }

  const totalDays = daysInMonth(year, month);
  const lastDay = upToDay ? Math.min(upToDay, totalDays) : totalDays;
  const startDate = getAccountEffectiveStartDate(account, transactions);
  const firstOfMonth = formatDateParts(year, month, 1);

  // Pre-filter transactions affecting this account up to the end of the target month
  const endOfPeriod = formatDateParts(year, month, lastDay);
  const dailyDelta = new Map<string, number>();
  let runningBalance = account.initial_balance;

  for (const tx of transactions) {
    if (tx.date > endOfPeriod) continue;
    let delta = 0;
    if (tx.type === "income" && tx.account_id === account.id) {
      delta = tx.amount;
    } else if (tx.type === "expense" && tx.account_id === account.id) {
      delta = -tx.amount;
    } else if (tx.type === "transfer") {
      if (tx.account_id === account.id) delta -= tx.amount;
      if (tx.to_account_id === account.id) delta += tx.amount;
    }

    if (delta === 0) continue;

    if (tx.date < firstOfMonth) {
      runningBalance += delta;
    } else {
      dailyDelta.set(tx.date, (dailyDelta.get(tx.date) ?? 0) + delta);
    }
  }

  const dailyRate = account.interest_rate / 100 / 365;
  let grossAccrual = 0;
  let accruedDays = 0;

  for (let day = 1; day <= lastDay; day++) {
    const dateStr = formatDateParts(year, month, day);
    const delta = dailyDelta.get(dateStr);
    if (delta) {
      runningBalance += delta;
    }

    if (dateStr < startDate) continue;

    accruedDays += 1;
    if (runningBalance > 0) {
      grossAccrual += runningBalance * dailyRate;
    }
  }

  const gross = roundCzk(grossAccrual);
  const net = roundCzk(grossAccrual * (1 - WITHHOLDING_TAX_RATE));
  const tax = roundCzk(gross - net);

  return { gross, tax, net, accruedDays };
}

/**
 * Estimates month-to-date accrued net interest + full-month projection for display on cards.
 */
export function estimateCurrentMonthInterest(
  account: Account,
  transactions: Transaction[],
  todayStr: string = getTodayDateString()
): { accruedToDateNet: number; projectedMonthNet: number } {
  if (
    account.type !== "savings" ||
    account.interest_rate === null ||
    account.interest_rate <= 0
  ) {
    return { accruedToDateNet: 0, projectedMonthNet: 0 };
  }

  const { year, month, day } = parseDateParts(todayStr);
  const totalDays = daysInMonth(year, month);
  const mtd = calculateMonthlySavingsInterest(account, transactions, year, month, day);

  const currentBalance = Math.max(0, getAccountBalance(account, transactions, todayStr));
  const remainingDays = Math.max(0, totalDays - day);
  const remainingGross =
    currentBalance * (account.interest_rate / 100 / 365) * remainingDays;
  const projectedNet = roundCzk((mtd.gross + remainingGross) * (1 - WITHHOLDING_TAX_RATE));

  return {
    accruedToDateNet: mtd.net,
    projectedMonthNet: projectedNet,
  };
}
