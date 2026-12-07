"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

interface ModalSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

export function ModalSheet({ open, onClose, title, children }: ModalSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-h-[92dvh] overflow-y-auto rounded-t-[28px] bg-[#F2F2F7] text-slate-900 shadow-2xl dark:bg-[#1C1C1E] dark:text-white sm:max-w-lg sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* iOS grab handle */}
        <div className="sticky top-0 z-10 bg-[#F2F2F7]/95 px-5 pb-3 pt-2.5 backdrop-blur-md dark:bg-[#1C1C1E]/95">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 dark:bg-zinc-600 sm:hidden" />
          <div className="flex items-center justify-between">
            <h2 className="text-[19px] font-semibold tracking-tight">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Zavřít"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200/80 text-slate-600 transition active:scale-95 dark:bg-zinc-800 dark:text-zinc-300"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-1">
          {children}
        </div>
      </div>
    </div>
  );
}
