"use client";

import React, { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import type { Account, AccountType } from "@/types/finance";
import { ACCOUNT_COLORS, ACCOUNT_TYPE_LABELS } from "@/lib/constants";
import { useFinance } from "@/context/FinanceContext";
import { ModalSheet } from "./ModalSheet";

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  editingAccount?: Account | null;
}

const ACCOUNT_TYPES: AccountType[] = ["checking", "savings", "cash", "other"];

export function AccountModal({
  open,
  onClose,
  editingAccount,
}: AccountModalProps) {
  const { addAccount, updateAccount, deleteAccount } = useFinance();

  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("checking");
  const [initialBalance, setInitialBalance] = useState("0");
  const [interestRate, setInterestRate] = useState("4.0");
  const [color, setColor] = useState(ACCOUNT_COLORS[0]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    if (editingAccount) {
      setName(editingAccount.name);
      setType(editingAccount.type);
      setInitialBalance(String(editingAccount.initial_balance));
      setInterestRate(
        editingAccount.interest_rate !== null
          ? String(editingAccount.interest_rate)
          : ""
      );
      setColor(editingAccount.color || ACCOUNT_COLORS[0]);
    } else {
      setName("");
      setType("checking");
      setInitialBalance("");
      setInterestRate("4.0");
      setColor(ACCOUNT_COLORS[0]);
    }
  }, [open, editingAccount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const parsedBalance = parseFloat(initialBalance.replace(",", ".")) || 0;
    const parsedRate =
      type === "savings" && interestRate.trim() !== ""
        ? Math.max(0, parseFloat(interestRate.replace(",", ".")) || 0)
        : null;

    setSubmitting(true);
    try {
      if (editingAccount) {
        await updateAccount(editingAccount.id, {
          name: name.trim(),
          type,
          initial_balance: parsedBalance,
          interest_rate: parsedRate,
          color,
        });
      } else {
        await addAccount({
          name: name.trim(),
          type,
          initial_balance: parsedBalance,
          interest_rate: parsedRate,
          color,
        });
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editingAccount) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSubmitting(true);
    try {
      await deleteAccount(editingAccount.id);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={editingAccount ? "Upravit účet" : "Nový účet"}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-2xl bg-white p-4 shadow-sm dark:bg-[#2C2C2E]">
          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Název účtu
          </label>
          <input
            type="text"
            required
            placeholder="např. Běžný účet ČS, Spořící účet, Hotovost"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 text-[16px] text-slate-900 outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#1C1C1E] dark:text-white"
          />

          <label className="mb-1.5 mt-4 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Typ účtu
          </label>
          <div className="grid grid-cols-2 gap-2">
            {ACCOUNT_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  type === t
                    ? "bg-[#007AFF] text-white shadow-sm"
                    : "bg-slate-100 text-slate-700 dark:bg-[#1C1C1E] dark:text-zinc-300"
                }`}
              >
                {ACCOUNT_TYPE_LABELS[t]}
              </button>
            ))}
          </div>

          <label className="mb-1.5 mt-4 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Počáteční zůstatek (Kč)
          </label>
          <input
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={initialBalance}
            onChange={(e) => setInitialBalance(e.target.value)}
            className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 text-[18px] font-semibold tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#1C1C1E] dark:text-white"
          />

          {type === "savings" && (
            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Roční úroková sazba (% p.a.)
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="4.0"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 text-[16px] font-semibold tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-[#34C759] dark:bg-[#1C1C1E] dark:text-white"
              />
              <p className="mt-1.5 text-xs text-slate-500 dark:text-zinc-400">
                Denní úročení (zůstatek × sazba / 365). Výplata probíhá vždy 1.
                dne v měsíci po odečtení 15% srážkové daně.
              </p>
            </div>
          )}

          <label className="mb-2 mt-4 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Barva karty
          </label>
          <div className="flex flex-wrap gap-2.5">
            {ACCOUNT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Barva ${c}`}
                onClick={() => setColor(c)}
                className={`h-8 w-8 rounded-full transition ${
                  color === c
                    ? "scale-110 ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-[#2C2C2E]"
                    : "opacity-80"
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || !name.trim()}
          className="w-full rounded-2xl bg-[#007AFF] py-3.5 text-[16px] font-semibold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50"
        >
          {editingAccount ? "Uložit změny" : "Přidat účet"}
        </button>

        {editingAccount && (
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
              ? "Opravdu smazat účet a jeho transakce?"
              : "Smazat účet"}
          </button>
        )}
      </form>
    </ModalSheet>
  );
}
