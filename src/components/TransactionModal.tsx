"use client";

import React, { useEffect, useMemo, useState } from "react";
import { PiggyBank, Trash2 } from "lucide-react";
import type { Transaction, TransactionType } from "@/types/finance";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/lib/constants";
import { calculateRoundUpSave } from "@/lib/finance";
import { formatCzk, getTodayDateString, roundCzk } from "@/lib/format";
import { useFinance } from "@/context/FinanceContext";
import { ModalSheet } from "./ModalSheet";
import { CategoryIcon } from "./CategoryIcon";

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  editingTransaction?: Transaction | null;
  defaultType?: TransactionType;
}

export function TransactionModal({
  open,
  onClose,
  editingTransaction,
  defaultType = "expense",
}: TransactionModalProps) {
  const {
    accounts,
    settings,
    addTransaction,
    updateTransaction,
    deleteTransaction,
  } = useFinance();

  const [type, setType] = useState<TransactionType>(defaultType);
  const [amountStr, setAmountStr] = useState("");
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [category, setCategory] = useState("Jídlo");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(getTodayDateString());
  const [applyRoundUp, setApplyRoundUp] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const defaultSavingsAccount = useMemo(
    () =>
      accounts.find((a) => a.id === settings.default_savings_account_id) ?? null,
    [accounts, settings.default_savings_account_id]
  );

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);

    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountStr(String(editingTransaction.amount));
      setAccountId(editingTransaction.account_id);
      setToAccountId(editingTransaction.to_account_id ?? "");
      setCategory(editingTransaction.category);
      setNote(editingTransaction.note);
      setDate(editingTransaction.date);
      setApplyRoundUp(false);
    } else {
      const firstChecking =
        accounts.find((a) => a.type === "checking") ?? accounts[0];
      const secondAcc =
        accounts.find((a) => a.id !== firstChecking?.id) ?? accounts[0];

      setType(defaultType);
      setAmountStr("");
      setAccountId(firstChecking?.id ?? "");
      setToAccountId(secondAcc?.id ?? "");
      setCategory(
        defaultType === "income"
          ? "Výplata / Kapesné"
          : defaultType === "transfer"
            ? "Spoření"
            : "Jídlo"
      );
      setNote("");
      setDate(getTodayDateString());
      setApplyRoundUp(settings.round_up_default_enabled);
    }
  }, [open, editingTransaction, defaultType, accounts, settings.round_up_default_enabled]);

  const parsedAmount = useMemo(() => {
    const n = parseFloat(amountStr.replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(n) && n > 0 ? roundCzk(n) : 0;
  }, [amountStr]);

  const roundUpPreview = useMemo(() => {
    if (
      editingTransaction ||
      type !== "expense" ||
      !applyRoundUp ||
      !defaultSavingsAccount ||
      defaultSavingsAccount.id === accountId ||
      parsedAmount <= 0
    ) {
      return 0;
    }
    return calculateRoundUpSave(parsedAmount);
  }, [
    editingTransaction,
    type,
    applyRoundUp,
    defaultSavingsAccount,
    accountId,
    parsedAmount,
  ]);

  const categoryList =
    type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    if (nextType === "income") setCategory("Výplata / Kapesné");
    else if (nextType === "transfer") setCategory("Spoření");
    else setCategory("Jídlo");

    if (nextType === "transfer" && (!toAccountId || toAccountId === accountId)) {
      const alt = accounts.find((a) => a.id !== accountId);
      if (alt) setToAccountId(alt.id);
    }
  };

  const canSubmit =
    parsedAmount > 0 &&
    Boolean(accountId) &&
    (type !== "transfer" || (Boolean(toAccountId) && toAccountId !== accountId));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    try {
      if (editingTransaction) {
        await updateTransaction(editingTransaction.id, {
          type,
          amount: parsedAmount,
          account_id: accountId,
          to_account_id: type === "transfer" ? toAccountId : null,
          category: type === "transfer" ? "Spoření" : category,
          note: note.trim(),
          date,
        });
      } else {
        await addTransaction({
          type,
          amount: parsedAmount,
          account_id: accountId,
          to_account_id: type === "transfer" ? toAccountId : null,
          category: type === "transfer" ? "Spoření" : category,
          note: note.trim(),
          date,
          applyRoundUp: type === "expense" && applyRoundUp,
        });
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editingTransaction) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSubmitting(true);
    try {
      await deleteTransaction(editingTransaction.id);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const nextTen =
    parsedAmount > 0 ? Math.ceil(parsedAmount / 10) * 10 : 0;
  const roundUpDiff =
    parsedAmount > 0 ? roundCzk(nextTen - parsedAmount) : 0;

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={editingTransaction ? "Upravit transakci" : "Nová transakce"}
    >
      {accounts.length === 0 ? (
        <div className="rounded-2xl bg-white p-5 text-center dark:bg-[#2C2C2E]">
          <p className="text-sm text-slate-600 dark:text-zinc-300">
            Nejdříve prosím vytvořte alespoň jeden účet na Přehledu.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* iOS Segmented Control */}
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-200/80 p-1 dark:bg-[#2C2C2E]">
            {(
              [
                { id: "expense", label: "Výdaj" },
                { id: "income", label: "Příjem" },
                { id: "transfer", label: "Převod" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleTypeChange(opt.id)}
                className={`rounded-xl py-2 text-sm font-semibold transition ${
                  type === opt.id
                    ? "bg-white text-slate-900 shadow-sm dark:bg-[#3A3A3C] dark:text-white"
                    : "text-slate-600 dark:text-zinc-400"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Big Amount Input */}
          <div className="rounded-2xl bg-white p-4 shadow-sm dark:bg-[#2C2C2E]">
            <label className="mb-1 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Částka
            </label>
            <div className="flex items-baseline gap-2">
              <input
                type="text"
                inputMode="decimal"
                required
                placeholder="0"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="w-full bg-transparent text-[34px] font-bold tracking-tight tabular-nums text-slate-900 outline-none dark:text-white"
              />
              <span className="text-xl font-semibold text-slate-400 dark:text-zinc-500">
                Kč
              </span>
            </div>
          </div>

          {/* Platím a spořím Toggle (New Expenses Only) */}
          {!editingTransaction && type === "expense" && (
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-50/70 p-4 dark:border-emerald-500/25 dark:bg-emerald-950/30">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#34C759] text-white">
                    <PiggyBank size={18} />
                  </div>
                  <div>
                    <div className="text-[15px] font-semibold text-slate-900 dark:text-white">
                      Platím a spořím
                    </div>
                    <div className="text-xs text-slate-600 dark:text-zinc-400">
                      {defaultSavingsAccount
                        ? defaultSavingsAccount.id === accountId
                          ? "Nelze spořit na stejný účet, ze kterého platíte"
                          : `Cíl: ${defaultSavingsAccount.name}`
                        : "Nastavte výchozí spořící účet v záložce Automatizace"}
                    </div>
                  </div>
                </div>

                <label className="relative inline-flex cursor-pointer items-center">
                  <input
                    type="checkbox"
                    checked={
                      applyRoundUp &&
                      Boolean(defaultSavingsAccount) &&
                      defaultSavingsAccount?.id !== accountId
                    }
                    disabled={
                      !defaultSavingsAccount ||
                      defaultSavingsAccount.id === accountId
                    }
                    onChange={(e) => setApplyRoundUp(e.target.checked)}
                    className="peer sr-only"
                  />
                  <div className="h-7 w-12 rounded-full bg-slate-300 transition after:absolute after:left-[2px] after:top-[2px] after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition-all peer-checked:bg-[#34C759] peer-checked:after:translate-x-5 peer-disabled:opacity-40 dark:bg-zinc-700" />
                </label>
              </div>

              {roundUpPreview > 0 && defaultSavingsAccount && (
                <div className="mt-3 rounded-xl bg-white/80 px-3 py-2 text-xs text-slate-700 dark:bg-black/25 dark:text-zinc-200">
                  <div className="flex items-center justify-between font-semibold text-emerald-700 dark:text-emerald-400">
                    <span>Automatický převod na spoření:</span>
                    <span className="tabular-nums">
                      +{formatCzk(roundUpPreview)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                    Zaokrouhlení na {formatCzk(nextTen)} (+
                    {formatCzk(roundUpDiff)}) + 10 Kč navíc
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Account & Date */}
          <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-[#2C2C2E]">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                {type === "transfer" ? "Z účtu" : "Účet"}
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 text-[16px] text-slate-900 outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#1C1C1E] dark:text-white"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>

            {type === "transfer" && (
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Na účet
                </label>
                <select
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                  className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 text-[16px] text-slate-900 outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#1C1C1E] dark:text-white"
                >
                  <option value="">— Vyberte cílový účet —</option>
                  {accounts
                    .filter((a) => a.id !== accountId)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Datum
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 text-[16px] text-slate-900 outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#1C1C1E] dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Poznámka (volitelná)
                </label>
                <input
                  type="text"
                  placeholder="např. Oběd, Lidl, Nájem..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 text-[16px] text-slate-900 outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#1C1C1E] dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Categories (hidden for transfers) */}
          {type !== "transfer" && (
            <div className="rounded-2xl bg-white p-4 shadow-sm dark:bg-[#2C2C2E]">
              <label className="mb-2.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Kategorie
              </label>
              <div className="flex flex-wrap gap-2">
                {categoryList.map((cat) => {
                  const selected = category === cat.name;
                  return (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => setCategory(cat.name)}
                      className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                        selected
                          ? "text-white shadow-sm"
                          : "bg-slate-100 text-slate-700 dark:bg-[#1C1C1E] dark:text-zinc-300"
                      }`}
                      style={
                        selected ? { backgroundColor: cat.color } : undefined
                      }
                    >
                      <CategoryIcon category={cat.name} size={14} />
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !canSubmit}
            className="w-full rounded-2xl bg-[#007AFF] py-3.5 text-[16px] font-semibold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50"
          >
            {editingTransaction
              ? "Uložit úpravy"
              : roundUpPreview > 0
                ? `Uložit (−${formatCzk(parsedAmount)} + spoření ${formatCzk(roundUpPreview)})`
                : "Přidat transakci"}
          </button>

          {editingTransaction && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={submitting}
              className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-[15px] font-semibold transition ${
                confirmDelete
                  ? "bg-[#FF3B30] text-white"
                  : "bg-red-50 text-[#FF3B30] dark:bg-red-950/40 dark:text-[#FF453A]"
              }`}
            >
              <Trash2 size={17} />
              {confirmDelete
                ? "Opravdu smazat tuto transakci?"
                : "Smazat transakci"}
            </button>
          )}
        </form>
      )}
    </ModalSheet>
  );
}
