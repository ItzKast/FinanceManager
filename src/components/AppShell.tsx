"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Cloud,
  LayoutGrid,
  Plus,
  Repeat,
} from "lucide-react";
import type {
  Account,
  StandingOrder,
  TabId,
  Transaction,
  TransactionType,
} from "@/types/finance";
import { useFinance } from "@/context/FinanceContext";
import { DashboardTab } from "./DashboardTab";
import { AnalyticsTab } from "./AnalyticsTab";
import { AutomationTab } from "./AutomationTab";
import { SyncTab } from "./SyncTab";
import { AccountModal } from "./AccountModal";
import { TransactionModal } from "./TransactionModal";
import { StandingOrderModal } from "./StandingOrderModal";

const TAB_ITEMS: { id: TabId; label: string; title: string; icon: React.ReactNode }[] = [
  {
    id: "dashboard",
    label: "Přehled",
    title: "Přehled",
    icon: <LayoutGrid size={22} />,
  },
  {
    id: "analytics",
    label: "Statistiky",
    title: "Statistiky",
    icon: <BarChart3 size={22} />,
  },
  {
    id: "automation",
    label: "Automatizace",
    title: "Automatizace",
    icon: <Repeat size={22} />,
  },
  {
    id: "sync",
    label: "Synchronizace",
    title: "Synchronizace",
    icon: <Cloud size={22} />,
  },
];

export function AppShell() {
  const { hydrated, accounts, toast, pendingInvite } = useFinance();

  const [activeTab, setActiveTab] = useState<TabId>("dashboard");

  // Automatically jump to Synchronizace tab when opened via a shared pairing link (?room=...&pin=...)
  useEffect(() => {
    if (pendingInvite) {
      setActiveTab("sync");
    }
  }, [pendingInvite]);

  // Modal state
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [txDefaultType, setTxDefaultType] = useState<TransactionType>("expense");

  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<StandingOrder | null>(null);

  const openNewAccount = () => {
    setEditingAccount(null);
    setAccountModalOpen(true);
  };

  const openEditAccount = (acc: Account) => {
    setEditingAccount(acc);
    setAccountModalOpen(true);
  };

  const openNewTransaction = (defaultType: TransactionType = "expense") => {
    setEditingTx(null);
    setTxDefaultType(defaultType);
    setTxModalOpen(true);
  };

  const openEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setTxModalOpen(true);
  };

  const openNewStandingOrder = () => {
    setEditingOrder(null);
    setOrderModalOpen(true);
  };

  const openEditStandingOrder = (order: StandingOrder) => {
    setEditingOrder(order);
    setOrderModalOpen(true);
  };

  const activeTabMeta = TAB_ITEMS.find((t) => t.id === activeTab) ?? TAB_ITEMS[0];

  return (
    <div className="min-h-dvh bg-[#F2F2F7] text-slate-900 dark:bg-black dark:text-white">
      {/* Top Safe-Area Sticky iOS Header */}
      <header className="sticky top-0 z-30 border-b border-black/[0.05] bg-[#F2F2F7]/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl dark:border-white/[0.08] dark:bg-black/80">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <h1 className="text-[22px] font-bold tracking-tight">
            {activeTabMeta.title}
          </h1>

          {activeTab === "dashboard" && accounts.length > 0 && (
            <button
              type="button"
              onClick={() => openNewTransaction("expense")}
              aria-label="Přidat transakci"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#007AFF] text-white shadow-sm transition active:scale-95 dark:bg-[#0A84FF]"
            >
              <Plus size={20} strokeWidth={2.5} />
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-3xl px-4 pb-[calc(env(safe-area-inset-bottom)+6.25rem)] pt-4">
        {!hydrated ? (
          <div className="space-y-4">
            <div className="h-44 animate-pulse rounded-[28px] bg-slate-200 dark:bg-zinc-900" />
            <div className="grid grid-cols-2 gap-3">
              <div className="h-32 animate-pulse rounded-[22px] bg-slate-200 dark:bg-zinc-900" />
              <div className="h-32 animate-pulse rounded-[22px] bg-slate-200 dark:bg-zinc-900" />
            </div>
          </div>
        ) : (
          <>
            {activeTab === "dashboard" && (
              <DashboardTab
                onOpenNewAccount={openNewAccount}
                onEditAccount={openEditAccount}
                onOpenNewTransaction={openNewTransaction}
                onEditTransaction={openEditTransaction}
              />
            )}
            {activeTab === "analytics" && <AnalyticsTab />}
            {activeTab === "automation" && (
              <AutomationTab
                onOpenNewStandingOrder={openNewStandingOrder}
                onEditStandingOrder={openEditStandingOrder}
              />
            )}
            {activeTab === "sync" && <SyncTab />}
          </>
        )}
      </main>

      {/* Floating Quick Add Button (Dashboard) */}
      {hydrated && activeTab === "dashboard" && accounts.length > 0 && (
        <button
          type="button"
          onClick={() => openNewTransaction("expense")}
          aria-label="Rychle přidat platbu"
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] right-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-[#007AFF] text-white shadow-xl shadow-blue-500/35 transition active:scale-95 dark:bg-[#0A84FF] md:right-8"
        >
          <Plus size={26} strokeWidth={2.5} />
        </button>
      )}

      {/* Toast Notification Pill */}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4rem)] z-50 flex justify-center px-4">
          <div
            className={`rounded-full px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-md ${
              toast.tone === "success"
                ? "bg-[#34C759]/95"
                : toast.tone === "error"
                  ? "bg-[#FF3B30]/95"
                  : "bg-slate-900/90 dark:bg-zinc-800/95"
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {/* Bottom iOS Tab Bar */}
      <nav
        aria-label="Hlavní navigace"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-black/[0.08] bg-white/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-2xl dark:border-white/[0.1] dark:bg-[#161618]/85"
      >
        <div className="mx-auto grid max-w-3xl grid-cols-4">
          {TAB_ITEMS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 transition ${
                  active
                    ? "text-[#007AFF] dark:text-[#0A84FF]"
                    : "text-slate-400 dark:text-zinc-500"
                }`}
              >
                {tab.icon}
                <span className="text-[10px] font-semibold tracking-tight">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <AccountModal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        editingAccount={editingAccount}
      />
      <TransactionModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        editingTransaction={editingTx}
        defaultType={txDefaultType}
      />
      <StandingOrderModal
        open={orderModalOpen}
        onClose={() => setOrderModalOpen(false)}
        editingOrder={editingOrder}
      />
    </div>
  );
}
