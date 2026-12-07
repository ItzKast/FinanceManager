import type {
  Account,
  RoomSettings,
  StandingOrder,
  Transaction,
} from "@/types/finance";
import { calculateMonthlySavingsInterest } from "./finance";
import {
  addDays,
  daysInMonth,
  generateUuid,
  getPrevYearMonth,
  getTodayDateString,
  parseDateParts,
  toYearMonth,
} from "./format";

export interface CatchUpResult {
  newTransactions: Transaction[];
  updatedStandingOrders: StandingOrder[];
  newLastProcessedDate: string;
  summary: {
    interestCount: number;
    standingOrderCount: number;
  };
}

/**
 * Deterministic chronological catch-up engine.
 *
 * Runs whenever the PWA opens or syncs. Steps day-by-day from `last_processed_date`
 * through `today` in exact chronological order so that:
 *  1) Monthly standing order transfers into savings are applied before the 1st of the
 *     next month, ensuring daily interest accruals reflect them accurately.
 *  2) On the 1st day of every month, savings accounts receive their accrued monthly
 *     interest minus 15% withholding tax as an actual Income transaction dated YYYY-MM-01.
 *  3) Every generated transaction gets a deterministic `idempotency_key` so repeated
 *     runs or concurrent iPhone + iPad opens never create duplicate entries.
 */
export function runCatchUpEngine(params: {
  accounts: Account[];
  transactions: Transaction[];
  standingOrders: StandingOrder[];
  settings: RoomSettings;
  today?: string;
}): CatchUpResult {
  const today = params.today ?? getTodayDateString();
  const { accounts, settings } = params;

  const accountMap = new Map<string, Account>();
  for (const acc of accounts) {
    accountMap.set(acc.id, acc);
  }

  // Track all existing idempotency keys
  const existingKeys = new Set<string>();
  for (const tx of params.transactions) {
    if (tx.idempotency_key) {
      existingKeys.add(tx.idempotency_key);
    }
  }

  // Determine earliest date to scan
  let scanStart = settings.last_processed_date;

  // Also ensure active standing orders with a start_date earlier than scanStart (or when uninitialized) get caught up
  const activeOrders = params.standingOrders.filter((o) => o.is_active);
  for (const order of activeOrders) {
    if (!scanStart) {
      if (order.start_date <= today) {
        scanStart = !scanStart || order.start_date < scanStart ? order.start_date : scanStart;
      }
    } else if (order.start_date < scanStart && !order.last_executed_month) {
      scanStart = order.start_date;
    }
  }

  if (!scanStart) {
    // Brand-new workspace with no prior watermark: check today only
    scanStart = today;
  }

  // Safety guard: cap catch-up lookback to 730 days (2 years)
  const minAllowedDate = addDays(today, -730);
  if (scanStart < minAllowedDate) {
    scanStart = minAllowedDate;
  }

  if (scanStart > today) {
    return {
      newTransactions: [],
      updatedStandingOrders: [],
      newLastProcessedDate: settings.last_processed_date ?? today,
      summary: { interestCount: 0, standingOrderCount: 0 },
    };
  }

  const workingTransactions: Transaction[] = [...params.transactions];
  const newTransactions: Transaction[] = [];
  const modifiedOrders = new Map<string, StandingOrder>();

  let interestCount = 0;
  let standingOrderCount = 0;

  // Step chronologically day-by-day through `today`
  let cursor = scanStart;
  while (cursor <= today) {
    const { year, month, day } = parseDateParts(cursor);
    const currentYearMonth = toYearMonth(year, month);

    // 1. First day of the month -> credit previous month's savings interest (minus 15% tax)
    if (day === 1) {
      const prev = getPrevYearMonth(year, month);

      for (const acc of accounts) {
        if (
          acc.type !== "savings" ||
          acc.interest_rate === null ||
          acc.interest_rate <= 0
        ) {
          continue;
        }

        const idempotencyKey = `interest:${acc.id}:${currentYearMonth}`;
        if (existingKeys.has(idempotencyKey)) continue;

        const { net } = calculateMonthlySavingsInterest(
          acc,
          workingTransactions,
          prev.year,
          prev.month
        );

        if (net >= 0.01) {
          const interestTx: Transaction = {
            id: generateUuid(),
            type: "income",
            amount: net,
            account_id: acc.id,
            to_account_id: null,
            category: "Úroky",
            note: "Úrok ze spoření (po 15% dani)",
            date: cursor, // exact 1st of the payout month
            is_round_up: false,
            parent_transaction_id: null,
            idempotency_key: idempotencyKey,
            created_at: new Date().toISOString(),
          };

          workingTransactions.push(interestTx);
          newTransactions.push(interestTx);
          existingKeys.add(idempotencyKey);
          interestCount += 1;
        }
      }
    }

    // 2. Standing orders scheduled for this calendar day
    const maxDayThisMonth = daysInMonth(year, month);
    for (const order of activeOrders) {
      if (order.start_date > cursor) continue;

      const scheduledDay = Math.min(order.day_of_month, maxDayThisMonth);
      if (day !== scheduledDay) continue;

      // Validate accounts still exist
      if (!accountMap.has(order.account_id)) continue;
      if (order.type === "transfer") {
        if (!order.to_account_id || !accountMap.has(order.to_account_id)) continue;
        if (order.to_account_id === order.account_id) continue;
      }

      const idempotencyKey = `standing:${order.id}:${currentYearMonth}`;
      if (existingKeys.has(idempotencyKey)) continue;

      const tx: Transaction = {
        id: generateUuid(),
        type: order.type,
        amount: order.amount,
        account_id: order.account_id,
        to_account_id: order.type === "transfer" ? order.to_account_id : null,
        category: order.category,
        note: `Trvalá platba: ${order.title}`,
        date: cursor,
        is_round_up: false,
        parent_transaction_id: null,
        idempotency_key: idempotencyKey,
        created_at: new Date().toISOString(),
      };

      workingTransactions.push(tx);
      newTransactions.push(tx);
      existingKeys.add(idempotencyKey);
      standingOrderCount += 1;

      const updatedOrder: StandingOrder = {
        ...(modifiedOrders.get(order.id) ?? order),
        last_executed_month: currentYearMonth,
        updated_at: new Date().toISOString(),
      };
      modifiedOrders.set(order.id, updatedOrder);
    }

    cursor = addDays(cursor, 1);
  }

  return {
    newTransactions,
    updatedStandingOrders: Array.from(modifiedOrders.values()),
    newLastProcessedDate: today,
    summary: {
      interestCount,
      standingOrderCount,
    },
  };
}
