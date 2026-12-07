import type { Account, RoomSettings, StandingOrder, Transaction } from "@/types/finance";
import { calculateRoundUpSave } from "./finance";
import { addDays, formatDateParts, generateUuid, getPrevYearMonth, getTodayDateString, parseDateParts } from "./format";

export function createDemoDataset(): {
  accounts: Account[];
  transactions: Transaction[];
  standingOrders: StandingOrder[];
  settings: RoomSettings;
} {
  const today = getTodayDateString();
  const { year, month } = parseDateParts(today);
  const prev = getPrevYearMonth(year, month);
  const createdIso = `${formatDateParts(prev.year, prev.month, 1)}T08:00:00.000Z`;

  const checkingId = generateUuid();
  const savingsId = generateUuid();
  const cashId = generateUuid();

  const accounts: Account[] = [
    {
      id: checkingId,
      name: "Běžný účet ČS",
      type: "checking",
      initial_balance: 18500,
      interest_rate: null,
      color: "#007AFF",
      sort_order: 0,
      created_at: createdIso,
    },
    {
      id: savingsId,
      name: "Spořící účet",
      type: "savings",
      initial_balance: 35000,
      interest_rate: 4.0,
      color: "#34C759",
      sort_order: 1,
      created_at: createdIso,
    },
    {
      id: cashId,
      name: "Peněženka",
      type: "cash",
      initial_balance: 1850,
      interest_rate: null,
      color: "#FF9500",
      sort_order: 2,
      created_at: createdIso,
    },
  ];

  const txList: Transaction[] = [];

  const pushExpenseWithRoundUp = (
    amount: number,
    category: string,
    note: string,
    date: string,
    withRoundUp = true
  ) => {
    const expId = generateUuid();
    txList.push({
      id: expId,
      type: "expense",
      amount,
      account_id: checkingId,
      to_account_id: null,
      category,
      note,
      date,
      is_round_up: false,
      parent_transaction_id: null,
      idempotency_key: null,
      created_at: new Date().toISOString(),
    });

    if (withRoundUp) {
      const roundUpAmt = calculateRoundUpSave(amount);
      txList.push({
        id: generateUuid(),
        type: "transfer",
        amount: roundUpAmt,
        account_id: checkingId,
        to_account_id: savingsId,
        category: "Spoření",
        note: `Platím a spořím (${amount} Kč)`,
        date,
        is_round_up: true,
        parent_transaction_id: expId,
        idempotency_key: null,
        created_at: new Date().toISOString(),
      });
    }
  };

  // Previous month income & expenses
  txList.push({
    id: generateUuid(),
    type: "income",
    amount: 24500,
    account_id: checkingId,
    to_account_id: null,
    category: "Výplata / Kapesné",
    note: "Výplata za minulý měsíc",
    date: formatDateParts(prev.year, prev.month, 10),
    is_round_up: false,
    parent_transaction_id: null,
    idempotency_key: null,
    created_at: new Date().toISOString(),
  });

  pushExpenseWithRoundUp(143, "Jídlo", "Oběd menza & káva", addDays(today, -1), true);
  pushExpenseWithRoundUp(150, "Doprava", "Lítačka / jízdenka", addDays(today, -2), true);
  pushExpenseWithRoundUp(486, "Jídlo", "Nákup Lidl", addDays(today, -3), true);
  pushExpenseWithRoundUp(390, "Sport", "Posilovna vstup", addDays(today, -4), true);
  pushExpenseWithRoundUp(265, "Zábava", "Kino s přáteli", addDays(today, -6), true);

  // Cash expense
  txList.push({
    id: generateUuid(),
    type: "expense",
    amount: 120,
    account_id: cashId,
    to_account_id: null,
    category: "Jídlo",
    note: "Pekárna",
    date: today,
    is_round_up: false,
    parent_transaction_id: null,
    idempotency_key: null,
    created_at: new Date().toISOString(),
  });

  const standingOrders: StandingOrder[] = [
    {
      id: generateUuid(),
      title: "Kolej / Nájem",
      amount: 5400,
      day_of_month: 5,
      type: "expense",
      account_id: checkingId,
      to_account_id: null,
      category: "Kolej / Bydlení",
      is_active: true,
      start_date: formatDateParts(year, month, 1),
      last_executed_month: null,
      created_at: createdIso,
    },
    {
      id: generateUuid(),
      title: "Pravidelné spoření",
      amount: 2000,
      day_of_month: 15,
      type: "transfer",
      account_id: checkingId,
      to_account_id: savingsId,
      category: "Spoření",
      is_active: true,
      start_date: formatDateParts(year, month, 1),
      last_executed_month: null,
      created_at: createdIso,
    },
  ];

  // Set watermark to the 1st of the current month so catch-up immediately processes
  // last month's savings interest on the 1st AND any standing orders due so far this month!
  const settings: RoomSettings = {
    default_savings_account_id: savingsId,
    round_up_default_enabled: true,
    last_processed_date: formatDateParts(year, month, 1),
  };

  return {
    accounts,
    transactions: txList,
    standingOrders,
    settings,
  };
}
