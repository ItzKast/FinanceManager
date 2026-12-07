"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Cloud,
  CloudOff,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  RefreshCw,
  RotateCcw,
  Share,
  Share2,
  Smartphone,
  Sparkles,
  Upload,
  Wand2,
  WifiOff,
} from "lucide-react";
import type { FinanceBackup } from "@/types/finance";
import {
  buildPairingShareUrl,
  generateRoomPairing,
} from "@/lib/supabase";
import { getTodayDateString } from "@/lib/format";
import { useFinance } from "@/context/FinanceContext";

export function SyncTab() {
  const {
    pairing,
    pendingInvite,
    clearPendingInvite,
    syncStatus,
    syncError,
    lastSyncedAt,
    supabaseConfig,
    supabaseAvailable,
    updateSupabaseCredentials,
    resetSupabaseCredentials,
    createCloudRoom,
    joinCloudRoom,
    disconnectCloudRoom,
    forceSyncNow,
    exportBackupJson,
    importBackupJson,
    loadDemoData,
    showToast,
  } = useFinance();

  const [mode, setMode] = useState<"create" | "join">("create");
  const [codeInput, setCodeInput] = useState<string>(() => {
    const initial = generateRoomPairing();
    return initial.code;
  });
  const [pinInput, setPinInput] = useState<string>(
    () => generateRoomPairing().pin
  );
  const [showPin, setShowPin] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  // Collapsible Supabase Project Credentials state
  const [credsOpen, setCredsOpen] = useState<boolean>(!supabaseAvailable);
  const [urlInput, setUrlInput] = useState<string>(supabaseConfig.url);
  const [anonKeyInput, setAnonKeyInput] = useState<string>(
    supabaseConfig.anonKey
  );
  const [showAnonKey, setShowAnonKey] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Keep credential inputs synced if active config changes
  useEffect(() => {
    setUrlInput(supabaseConfig.url);
    setAnonKeyInput(supabaseConfig.anonKey);
    if (supabaseConfig.source === "none") {
      setCredsOpen(true);
    }
  }, [supabaseConfig.url, supabaseConfig.anonKey, supabaseConfig.source]);

  // Pre-fill Room Code + PIN when opened via a shared iPhone/iPad pairing link
  useEffect(() => {
    if (!pendingInvite) return;
    setMode("join");
    setCodeInput(pendingInvite.code);
    setPinInput(pendingInvite.pin);
  }, [pendingInvite]);

  const handleGenerateNewCode = () => {
    const pair = generateRoomPairing();
    setCodeInput(pair.code);
    setPinInput(pair.pin);
    showToast(`Vygenerováno ID profilu ${pair.code} · PIN ${pair.pin}`, "info");
  };

  const activeCode = pairing ? pairing.code : codeInput.trim().toUpperCase();
  const activePin = pairing ? pairing.pin : pinInput.trim();

  const handleCopyPairing = async () => {
    if (!activeCode || !activePin) {
      showToast("Nejdříve zadejte nebo vygenerujte ID profilu a PIN", "error");
      return;
    }
    const shareUrl = buildPairingShareUrl(activeCode, activePin);
    const text = `Moje Finance — ID profilu: ${activeCode} | PIN: ${activePin}\n${shareUrl}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showToast("ID profilu, PIN a odkaz zkopírovány", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("Kopírování do schránky se nezdařilo", "error");
    }
  };

  const handleSharePairing = async () => {
    if (!activeCode || activePin.length < 4) {
      showToast("Zadejte ID profilu a alespoň 4místný PIN", "error");
      return;
    }
    const shareUrl = buildPairingShareUrl(activeCode, activePin);
    const shareText = `Moje Finance — Synchronizace profilu\nID profilu: ${activeCode}\nPIN: ${activePin}`;

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "Moje Finance — Synchronizace profilu",
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        // User cancelled share sheet -> no error toast needed
        if (err instanceof Error && err.name === "AbortError") return;
      }
    }

    // Fallback to clipboard copy on desktop/browsers without Web Share API
    await handleCopyPairing();
  };

  const handlePairSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim() || pinInput.trim().length < 4) {
      showToast("Zadejte ID profilu a alespoň 4místný PIN", "error");
      return;
    }
    setBusy(true);
    try {
      if (mode === "create") {
        await createCloudRoom(codeInput, pinInput);
      } else {
        await joinCloudRoom(codeInput, pinInput);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCredentials = (e: React.FormEvent) => {
    e.preventDefault();
    updateSupabaseCredentials(urlInput, anonKeyInput);
  };

  const handleDownloadJson = () => {
    const data = exportBackupJson();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `moje-finance-zaloha-${getTodayDateString()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("JSON záloha byla stažena", "success");
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FinanceBackup;
      await importBackupJson(parsed);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Nepodařilo se načíst JSON zálohu",
        "error"
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Top banner presentation based on real-time sync state
  const bannerTone =
    syncStatus === "error"
      ? "border-red-500/30 bg-red-50/90 dark:border-red-500/30 dark:bg-red-950/35"
      : syncStatus === "offline"
        ? "border-amber-500/30 bg-amber-50/90 dark:border-amber-500/30 dark:bg-amber-950/35"
        : pairing && syncStatus === "synced"
          ? "border-emerald-500/25 bg-emerald-50/85 dark:border-emerald-500/25 dark:bg-emerald-950/30"
          : "border-black/[0.05] bg-white dark:border-white/[0.06] dark:bg-[#1C1C1E]";

  const credSourceBadge =
    supabaseConfig.source === "env"
      ? {
          label: "Env",
          cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300",
        }
      : supabaseConfig.source === "custom"
        ? {
            label: "Custom",
            cls: "bg-blue-100 text-[#007AFF] dark:bg-blue-950/70 dark:text-[#0A84FF]",
          }
        : {
            label: "Nenastaveno",
            cls: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
          };

  return (
    <div className="space-y-5">
      {/* Top Real-Time Sync Status Banner */}
      <section className={`rounded-[24px] border p-4 shadow-sm ${bannerTone}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm ${
                syncStatus === "error"
                  ? "bg-[#FF3B30]"
                  : syncStatus === "offline"
                    ? "bg-[#FF9500]"
                    : pairing && syncStatus === "synced"
                      ? "bg-[#34C759]"
                      : "bg-[#007AFF]"
              }`}
            >
              {syncStatus === "error" ? (
                <AlertCircle size={22} />
              ) : syncStatus === "offline" ? (
                <WifiOff size={22} />
              ) : syncStatus === "syncing" ? (
                <RefreshCw size={20} className="animate-spin" />
              ) : pairing ? (
                <Cloud size={22} />
              ) : (
                <CloudOff size={22} />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[16px] font-semibold text-slate-900 dark:text-white">
                  {syncStatus === "error"
                    ? "Chyba synchronizace"
                    : syncStatus === "offline"
                      ? "Offline režim"
                      : syncStatus === "syncing"
                        ? "Synchronizuji se Supabase..."
                        : pairing
                          ? "Živá synchronizace aktivní"
                          : "Lokální režim (bez cloudu)"}
                </h2>
                {pairing && syncStatus === "synced" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#34C759]" />
                    Realtime
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-400">
                {pairing
                  ? lastSyncedAt
                    ? `Profil ${pairing.code} · Naposledy: ${new Date(lastSyncedAt).toLocaleTimeString("cs-CZ")}`
                    : `Profil ${pairing.code} · Okamžitý přenos mezi iPhonem a iPadem`
                  : "Data se ukládají do zařízení. Zadejte stejné ID profilu a PIN na iPhonu i iPadu pro synchronizaci financí."}
              </p>
            </div>
          </div>

          {pairing && (
            <button
              type="button"
              onClick={() => void forceSyncNow()}
              aria-label="Synchronizovat nyní"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#007AFF] shadow-sm transition active:scale-95 dark:bg-zinc-800 dark:text-[#0A84FF]"
            >
              <RefreshCw
                size={16}
                className={syncStatus === "syncing" ? "animate-spin" : ""}
              />
            </button>
          )}
        </div>

        {syncError && (
          <div className="mt-3 rounded-xl bg-white/80 px-3.5 py-2.5 text-xs font-medium text-[#FF3B30] dark:bg-black/30 dark:text-[#FF453A]">
            {syncError}
          </div>
        )}
      </section>

      {/* Incoming Pairing Link Banner (when opened on iPad via ?profile=...&pin=...) */}
      {pendingInvite && !pairing && (
        <section className="rounded-[22px] border border-blue-500/30 bg-blue-50/90 p-4 shadow-sm dark:border-blue-500/30 dark:bg-blue-950/35">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#007AFF] dark:text-[#0A84FF]">
              <Link2 size={17} />
              Načten synchronizační odkaz pro profil {pendingInvite.code}
            </div>
            <button
              type="button"
              onClick={clearPendingInvite}
              className="text-xs font-medium text-slate-500 dark:text-zinc-400"
            >
              Zavřít
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">
            ID profilu i PIN byly automaticky předvyplněny. Klepněte na tlačítko
            níže pro připojení tohoto zařízení.
          </p>
        </section>
      )}

      {/* Profile Sync ID / PIN Pairing Card */}
      <section className="rounded-[24px] bg-white p-5 shadow-sm dark:bg-[#1C1C1E]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <KeyRound size={18} className="text-[#007AFF] dark:text-[#0A84FF]" />
            <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white">
              Synchronizace iPhone & iPad (ID profilu + PIN)
            </h3>
          </div>
        </div>
        <p className="mt-1.5 text-xs text-slate-500 dark:text-zinc-400">
          Zadejte stejné ID profilu (synchronizační kód) a PIN na iPhonu i iPadu
          pro společnou synchronizaci vašich financí.
        </p>

        {pairing ? (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-slate-50 p-3.5 dark:bg-[#2C2C2E]">
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  ID profilu
                </div>
                <div className="mt-1 font-mono text-lg font-bold tracking-wider text-slate-900 dark:text-white">
                  {pairing.code}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3.5 dark:bg-[#2C2C2E]">
                <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  <span>PIN</span>
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    aria-label="Zobrazit nebo skrýt PIN"
                    className="text-[#007AFF] dark:text-[#0A84FF]"
                  >
                    {showPin ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                <div className="mt-1 font-mono text-lg font-bold tracking-widest text-slate-900 dark:text-white">
                  {showPin ? pairing.pin : "••••"}
                </div>
              </div>
            </div>

            {/* Copy + Pair/Share + Sync Actions */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyPairing()}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 py-3 text-sm font-semibold text-slate-800 transition active:scale-[0.98] dark:bg-[#2C2C2E] dark:text-white"
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? "Zkopírováno" : "Kopírovat"}
              </button>
              <button
                type="button"
                onClick={() => void handleSharePairing()}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#007AFF] py-3 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98] dark:bg-[#0A84FF]"
              >
                <Share2 size={16} />
                Párovat / Sdílet
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void forceSyncNow()}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 py-2.5 text-xs font-semibold text-slate-700 transition active:scale-[0.98] dark:bg-[#2C2C2E] dark:text-zinc-200"
              >
                <RefreshCw
                  size={14}
                  className={syncStatus === "syncing" ? "animate-spin" : ""}
                />
                Synchronizovat nyní
              </button>
              <button
                type="button"
                onClick={disconnectCloudRoom}
                className="rounded-2xl bg-red-50 py-2.5 text-xs font-semibold text-[#FF3B30] transition active:scale-[0.98] dark:bg-red-950/40 dark:text-[#FF453A]"
              >
                Odpojit zařízení
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handlePairSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-[#2C2C2E]">
              <button
                type="button"
                onClick={() => setMode("create")}
                className={`rounded-xl py-2 text-xs font-semibold transition ${
                  mode === "create"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-[#3A3A3C] dark:text-white"
                    : "text-slate-500 dark:text-zinc-400"
                }`}
              >
                Vytvořit profil
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("join");
                  if (!pendingInvite) {
                    setCodeInput("");
                    setPinInput("");
                  }
                }}
                className={`rounded-xl py-2 text-xs font-semibold transition ${
                  mode === "join"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-[#3A3A3C] dark:text-white"
                    : "text-slate-500 dark:text-zinc-400"
                }`}
              >
                Připojit profil
              </button>
            </div>

            {/* Profile Sync ID Input with inline Generate Code button */}
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                ID profilu / Synchronizační kód
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="NAPŘ. FIN-4821"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  className="min-w-0 flex-1 rounded-xl bg-slate-100 px-3.5 py-2.5 font-mono text-[15px] font-semibold uppercase text-slate-900 outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#2C2C2E] dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleGenerateNewCode}
                  title="Vygenerovat náhodné ID profilu a PIN"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs font-semibold text-[#007AFF] transition active:scale-95 dark:bg-[#2C2C2E] dark:text-[#0A84FF]"
                >
                  <Wand2 size={15} />
                  Generovat kód
                </button>
              </div>
            </div>

            {/* PIN Input */}
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                PIN (min. 4 znaky)
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                minLength={4}
                placeholder="2026"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 font-mono text-[15px] font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#2C2C2E] dark:text-white"
              />
            </div>

            {/* Quick Copy & Pair/Share row */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopyPairing()}
                disabled={!codeInput.trim() || pinInput.trim().length < 4}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2.5 text-xs font-semibold text-slate-700 transition active:scale-[0.98] disabled:opacity-45 dark:bg-[#2C2C2E] dark:text-zinc-200"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? "Zkopírováno" : "Kopírovat"}
              </button>
              <button
                type="button"
                onClick={() => void handleSharePairing()}
                disabled={!codeInput.trim() || pinInput.trim().length < 4}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2.5 text-xs font-semibold text-[#007AFF] transition active:scale-[0.98] disabled:opacity-45 dark:bg-[#2C2C2E] dark:text-[#0A84FF]"
              >
                <Share2 size={14} />
                Párovat / Sdílet
              </button>
            </div>

            <button
              type="submit"
              disabled={busy || !supabaseAvailable}
              className="w-full rounded-2xl bg-[#007AFF] py-3.5 text-[15px] font-semibold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50 dark:bg-[#0A84FF]"
            >
              {busy
                ? "Připojuji..."
                : mode === "create"
                  ? "Vytvořit a synchronizovat profil"
                  : "Připojit a synchronizovat profil"}
            </button>
          </form>
        )}
      </section>

      {/* Collapsible Supabase Project Credentials Card */}
      <section className="overflow-hidden rounded-[24px] bg-white shadow-sm dark:bg-[#1C1C1E]">
        <button
          type="button"
          onClick={() => setCredsOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition active:bg-slate-50 dark:active:bg-zinc-800/60"
        >
          <div className="flex items-center gap-2.5">
            <Database size={18} className="text-[#5856D6] dark:text-indigo-400" />
            <div>
              <div className="text-[15px] font-semibold text-slate-900 dark:text-white">
                Supabase Project Credentials
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                {supabaseConfig.source === "env"
                  ? "Načteno z proměnných prostředí (Vercel / .env.local)"
                  : supabaseConfig.source === "custom"
                    ? "Vlastní přepsání uložené lokálně v tomto zařízení"
                    : "Zadejte Project URL a Anon Key pro aktivaci cloudu"}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${credSourceBadge.cls}`}
            >
              {credSourceBadge.label}
            </span>
            <ChevronDown
              size={18}
              className={`text-slate-400 transition-transform duration-200 ${
                credsOpen ? "rotate-180" : ""
              }`}
            />
          </div>
        </button>

        {credsOpen && (
          <form
            onSubmit={handleSaveCredentials}
            className="space-y-3.5 border-t border-slate-100 px-5 pb-5 pt-4 dark:border-zinc-800"
          >
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Supabase Project URL
              </label>
              <input
                type="url"
                placeholder="https://xyzcompany.supabase.co"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 font-mono text-[13px] text-slate-900 outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#2C2C2E] dark:text-white"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Supabase Anon Public Key
                </label>
                <button
                  type="button"
                  onClick={() => setShowAnonKey((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#007AFF] dark:text-[#0A84FF]"
                >
                  {showAnonKey ? <EyeOff size={13} /> : <Eye size={13} />}
                  {showAnonKey ? "Skrýt" : "Zobrazit"}
                </button>
              </div>
              <input
                type={showAnonKey ? "text" : "password"}
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                value={anonKeyInput}
                onChange={(e) => setAnonKeyInput(e.target.value)}
                className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 font-mono text-[13px] text-slate-900 outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#2C2C2E] dark:text-white"
              />
            </div>

            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-zinc-400">
              Uloží se lokálně do{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 dark:bg-zinc-800">
                localStorage
              </code>{" "}
              v tomto zařízení jako záložní nastavení nebo přepsání proměnných z
              Vercelu (
              <code className="rounded bg-slate-100 px-1 py-0.5 dark:bg-zinc-800">
                NEXT_PUBLIC_SUPABASE_*
              </code>
              ).
            </p>

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 rounded-2xl bg-[#007AFF] py-2.5 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98] dark:bg-[#0A84FF]"
              >
                Uložit údaje do zařízení
              </button>

              {supabaseConfig.source === "custom" && (
                <button
                  type="button"
                  onClick={resetSupabaseCredentials}
                  title={
                    supabaseConfig.envConfigured
                      ? "Obnovit výchozí Env proměnné"
                      : "Vymazat uložené údaje"
                  }
                  className="inline-flex items-center gap-1 rounded-2xl bg-slate-100 px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition active:scale-[0.98] dark:bg-[#2C2C2E] dark:text-zinc-200"
                >
                  <RotateCcw size={14} />
                  {supabaseConfig.envConfigured ? "Zpět na Env" : "Vymazat"}
                </button>
              )}
            </div>
          </form>
        )}
      </section>

      {/* JSON Backup & Restore */}
      <section className="rounded-[24px] bg-white p-5 shadow-sm dark:bg-[#1C1C1E]">
        <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white">
          Záloha a přenos dat (JSON)
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
          Stáhněte si kompletní zálohu účtů, transakcí a trvalých plateb do
          Souborů / iCloud Drive, nebo ji obnovte na jiném zařízení.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 py-3 text-sm font-semibold text-slate-900 transition active:scale-[0.98] dark:bg-[#2C2C2E] dark:text-white"
          >
            <Download size={16} />
            Export JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 py-3 text-sm font-semibold text-slate-900 transition active:scale-[0.98] dark:bg-[#2C2C2E] dark:text-white"
          >
            <Upload size={16} />
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        <button
          type="button"
          onClick={() => void loadDemoData()}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-600 transition active:scale-[0.98] dark:border-zinc-700 dark:text-zinc-300"
        >
          <Sparkles size={14} />
          Načíst ukázková data (přepíše aktuální stav)
        </button>
      </section>

      {/* iOS / iPadOS Add to Home Screen Tip */}
      <section className="rounded-[24px] bg-white p-5 shadow-sm dark:bg-[#1C1C1E]">
        <div className="flex items-center gap-2.5">
          <Smartphone size={18} className="text-[#007AFF] dark:text-[#0A84FF]" />
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
            Instalace na iPhone a iPad
          </h3>
        </div>
        <ol className="mt-2.5 space-y-1.5 text-xs text-slate-600 dark:text-zinc-400">
          <li>
            1. Otevřete tuto stránku v prohlížeči <strong>Safari</strong>.
          </li>
          <li className="flex items-center gap-1">
            2. Klepněte na ikonu sdílení{" "}
            <Share size={13} className="inline text-[#007AFF]" /> ve spodní nebo
            horní liště.
          </li>
          <li>
            3. Zvolte <strong>„Přidat na plochu“</strong> — aplikace se spustí
            na celou obrazovku jako nativní bankovnictví.
          </li>
        </ol>
      </section>
    </div>
  );
}
