"use client";

import React, { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import type { StandingOrder, StandingOrderType } from "@/types/finance";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { getTodayDateString, roundCzk } from "@/lib/format";
import { useFinance } from "@/context/FinanceContext";
import { ModalSheet } from "./ModalSheet";

interface StandingOrderModalProps {
  open: boolean;
  onClose: () => void;
  editingOrder?: StandingOrder | null;
}

export function StandingOrderModal({
  open,
  onClose,
  editingOrder,
}: StandingOrderModalProps) {
  const { accounts, addStandingOrder, updateStandingOrder, deleteStandingOrder } =
    useFinance();

  const [title, setTitle] = useState("");
  const [amountStr, setAmountStr] = useState("");
  const [dayOfMonth, setDayOfMonth] = useState("1");
  const [type, setType] = useState<StandingOrderType>("expense");
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [category, setCategory] = useState("Kolej / Bydlení");
  const [startDate, setStartDate] = useState(getTodayDateString());
  const [isActive, setIsActive] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    if (editingOrder) {
      setTitle(editingOrder.title);
      setAmountStr(String(editingOrder.amount));
      setDayOfMonth(String(editingOrder.day_of_month));
      setType(editingOrder.type);
      setAccountId(editingOrder.account_id);
      setToAccountId(editingOrder.to_account_id ?? "");
      setCategory(editingOrder.category);
      setStartDate(editingOrder.start_date);
      setIsActive(editingOrder.is_active);
    } else {
      const first = accounts.find((a) => a.type === "checking") ?? accounts[0];
      const second = accounts.find((a) => a.id !== first?.id) ?? accounts[0];
      setTitle("");
      setAmountStr("");
      setDayOfMonth("1");
      setType("expense");
      setAccountId(first?.id ?? "");
      setToAccountId(second?.id ?? "");
      setCategory("Kolej / Bydlení");
      setStartDate(getTodayDateString());
      setIsActive(true);
    }
  }, [open, editingOrder, accounts]);

  const parsedAmount = parseFloat(amountStr.replace(",", ".")) || 0;
  const parsedDay = Math.min(31, Math.max(1, parseInt(dayOfMonth, 10) || 1));

  const canSubmit =
    Boolean(title.trim()) &&
    parsedAmount > 0 &&
    Boolean(accountId) &&
    (type !== "transfer" || (Boolean(toAccountId) && toAccountId !== accountId));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        amount: roundCzk(parsedAmount),
        day_of_month: parsedDay,
        type,
        account_id: accountId,
        to_account_id: type === "transfer" ? toAccountId : null,
        category: type === "transfer" ? "Spoření" : category,
        start_date: startDate,
        is_active: isActive,
      };
      if (editingOrder) {
        await updateStandingOrder(editingOrder.id, payload);
      } else {
        await addStandingOrder(payload);
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editingOrder) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSubmitting(true);
    try {
      await deleteStandingOrder(editingOrder.id);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={editingOrder ? "Upravit trvalou platbu" : "Nová trvalá platba"}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-200/80 p-1 dark:bg-[#2C2C2E]">
          {(
            [
              { id: "expense", label: "Měsíční výdaj" },
              { id: "transfer", label: "Měsíční převod" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setType(opt.id);
                if (
                  opt.id === "transfer" &&
                  (!toAccountId || toAccountId === accountId)
                ) {
                  const alt = accounts.find((a) => a.id !== accountId);
                  if (alt) setToAccountId(alt.id);
                }
              }}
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

        <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-[#2C2C2E]">
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Název platby
            </label>
            <input
              type="text"
              required
              placeholder="např. Kolej, Spotify, Spoření"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 text-[16px] text-slate-900 outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#1C1C1E] dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Částka (Kč)
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                placeholder="0"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 text-[16px] font-semibold tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#1C1C1E] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Den v měsíci (1–31)
              </label>
              <input
                type="number"
                min={1}
                max={31}
                required
                value={dayOfMonth}
                onChange={(e) => setDayOfMonth(e.target.value)}
                className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 text-[16px] font-semibold tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#1C1C1E] dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              {type === "transfer" ? "Z účtu" : "Platit z účtu"}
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

          {type === "expense" && (
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Kategorie
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 text-[16px] text-slate-900 outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#1C1C1E] dark:text-white"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat.name} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Platné od data
            </label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 text-[16px] text-slate-900 outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#1C1C1E] dark:text-white"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-sm font-medium text-slate-700 dark:text-zinc-200">
              Pravidlo aktivní
            </span>
            <label className="relative inline-flex cursor-pointer items-center">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="peer sr-only"
              />
              <div className="h-7 w-12 rounded-full bg-slate-300 transition after:absolute after:left-[2px] after:top-[2px] after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition-all peer-checked:bg-[#34C759] peer-checked:after:translate-x-5 dark:bg-zinc-700" />
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || !canSubmit}
          className="w-full rounded-2xl bg-[#007AFF] py-3.5 text-[16px] font-semibold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50"
        >
          {editingOrder ? "Uložit trvalou platbu" : "Vytvořit trvalou platbu"}
        </button>

        {editingOrder && (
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
            {confirmDelete ? "Opravdu smazat pravidlo?" : "Smazat trvalou platbu"}
          </button>
        )}
      </form>
    </ModalSheet>
  );
}
