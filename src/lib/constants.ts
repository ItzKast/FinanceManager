import type { AccountType } from "@/types/finance";

export interface CategoryMeta {
  name: string;
  color: string;
  icon: string;
  kind: "expense" | "income" | "both";
}

export const CATEGORIES: CategoryMeta[] = [
  { name: "Jídlo", color: "#FF9500", icon: "utensils", kind: "expense" },
  { name: "Kolej / Bydlení", color: "#5856D6", icon: "home", kind: "expense" },
  { name: "Doprava", color: "#007AFF", icon: "train", kind: "expense" },
  { name: "Zábava", color: "#AF52DE", icon: "sparkles", kind: "expense" },
  { name: "Sport", color: "#34C759", icon: "dumbbell", kind: "expense" },
  { name: "Oblečení", color: "#FF2D55", icon: "shirt", kind: "expense" },
  { name: "Výplata / Kapesné", color: "#30D158", icon: "banknote", kind: "income" },
  { name: "Úroky", color: "#00C7BE", icon: "percent", kind: "income" },
  { name: "Spoření", color: "#5AC8FA", icon: "piggy-bank", kind: "both" },
  { name: "Ostatní", color: "#8E8E93", icon: "tag", kind: "both" },
];

export const EXPENSE_CATEGORIES = CATEGORIES.filter(
  (c) => c.kind === "expense" || c.kind === "both"
);

export const INCOME_CATEGORIES = CATEGORIES.filter(
  (c) => c.kind === "income" || c.kind === "both"
);

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: "Hotovost",
  checking: "Běžný účet",
  savings: "Spořící účet",
  other: "Jiný účet",
};

export const ACCOUNT_COLORS = [
  "#007AFF", // Apple Blue
  "#34C759", // Apple Green
  "#5856D6", // Indigo
  "#FF9500", // Orange
  "#FF2D55", // Pink
  "#00C7BE", // Teal
  "#AF52DE", // Purple
  "#334155", // Slate
];

export function getCategoryColor(name: string): string {
  return CATEGORIES.find((c) => c.name === name)?.color ?? "#8E8E93";
}
