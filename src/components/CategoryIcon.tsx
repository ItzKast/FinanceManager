"use client";

import React from "react";
import {
  ArrowLeftRight,
  Banknote,
  CreditCard,
  Dumbbell,
  Home,
  Percent,
  PiggyBank,
  Shirt,
  Sparkles,
  Tag,
  TrainFront,
  Utensils,
  Wallet,
} from "lucide-react";
import type { AccountType } from "@/types/finance";
import { getCategoryColor } from "@/lib/constants";

export function CategoryIcon({
  category,
  size = 18,
  className = "",
}: {
  category: string;
  size?: number;
  className?: string;
}) {
  switch (category) {
    case "Jídlo":
      return <Utensils size={size} className={className} />;
    case "Kolej / Bydlení":
      return <Home size={size} className={className} />;
    case "Doprava":
      return <TrainFront size={size} className={className} />;
    case "Zábava":
      return <Sparkles size={size} className={className} />;
    case "Sport":
      return <Dumbbell size={size} className={className} />;
    case "Oblečení":
      return <Shirt size={size} className={className} />;
    case "Výplata / Kapesné":
      return <Banknote size={size} className={className} />;
    case "Úroky":
      return <Percent size={size} className={className} />;
    case "Spoření":
      return <PiggyBank size={size} className={className} />;
    case "Převod":
      return <ArrowLeftRight size={size} className={className} />;
    default:
      return <Tag size={size} className={className} />;
  }
}

export function CategoryBadge({
  category,
  isTransfer = false,
  isRoundUp = false,
}: {
  category: string;
  isTransfer?: boolean;
  isRoundUp?: boolean;
}) {
  const color = isRoundUp
    ? "#34C759"
    : isTransfer
      ? "#5856D6"
      : getCategoryColor(category);

  return (
    <div
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm"
      style={{ backgroundColor: color }}
    >
      <CategoryIcon
        category={isRoundUp ? "Spoření" : isTransfer ? "Převod" : category}
        size={18}
      />
    </div>
  );
}

export function AccountTypeIcon({
  type,
  size = 18,
  className = "",
}: {
  type: AccountType;
  size?: number;
  className?: string;
}) {
  switch (type) {
    case "cash":
      return <Banknote size={size} className={className} />;
    case "checking":
      return <CreditCard size={size} className={className} />;
    case "savings":
      return <PiggyBank size={size} className={className} />;
    default:
      return <Wallet size={size} className={className} />;
  }
}
