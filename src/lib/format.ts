/**
 * Pure calendar & Czech currency formatting helpers.
 * Uses local calendar dates (YYYY-MM-DD) without UTC shift bugs.
 */

export function roundCzk(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Formats an amount in CZK using Czech conventions:
 *  42350    -> "42 350 Kč"
 *  1250.5   -> "1 250,50 Kč"
 *  -143     -> "-143 Kč"
 */
export function formatCzk(amount: number, options?: { showSign?: boolean; forceDecimals?: boolean }): string {
  const rounded = roundCzk(amount);
  const abs = Math.abs(rounded);
  const hasDecimals = options?.forceDecimals || Math.abs(abs - Math.round(abs)) > 0.001;

  const formatted = new Intl.NumberFormat("cs-CZ", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(abs);

  const sign =
    rounded < 0
      ? "−"
      : options?.showSign && rounded > 0
        ? "+"
        : "";

  return `${sign}${formatted}\u00A0Kč`;
}

export function getTodayDateString(): string {
  const now = new Date();
  return formatDateParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function formatDateParts(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, "0");
  const m = String(month).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDateParts(dateStr: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateStr.slice(0, 10).split("-").map(Number);
  return {
    year: Number.isFinite(y) ? y : 2026,
    month: Number.isFinite(m) ? m : 1,
    day: Number.isFinite(d) ? d : 1,
  };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function addDays(dateStr: string, delta: number): string {
  const { year, month, day } = parseDateParts(dateStr);
  const dt = new Date(year, month - 1, day + delta);
  return formatDateParts(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}

export function getPrevYearMonth(year: number, month: number): { year: number; month: number } {
  if (month === 1) return { year: year - 1, month: 12 };
  return { year, month: month - 1 };
}

export function getNextYearMonth(year: number, month: number): { year: number; month: number } {
  if (month === 12) return { year: year + 1, month: 1 };
  return { year, month: month + 1 };
}

export function toYearMonth(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

export function isoToLocalDateString(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return getTodayDateString();
  return formatDateParts(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

const CZECH_MONTHS_NOM = [
  "Leden",
  "Únor",
  "Březen",
  "Duben",
  "Květen",
  "Červen",
  "Červenec",
  "Srpen",
  "Září",
  "Říjen",
  "Listopad",
  "Prosinec",
];

const CZECH_MONTHS_GEN = [
  "ledna",
  "února",
  "března",
  "dubna",
  "května",
  "června",
  "července",
  "srpna",
  "září",
  "října",
  "listopadu",
  "prosince",
];

export function formatMonthTitle(year: number, month: number): string {
  return `${CZECH_MONTHS_NOM[month - 1] ?? ""} ${year}`;
}

export function formatShortMonth(month: number): string {
  return (CZECH_MONTHS_NOM[month - 1] ?? "").slice(0, 3);
}

export function formatCzechDateHeading(dateStr: string): string {
  const today = getTodayDateString();
  const yesterday = addDays(today, -1);
  if (dateStr === today) return "Dnes";
  if (dateStr === yesterday) return "Včera";

  const { year, month, day } = parseDateParts(dateStr);
  const currentYear = parseDateParts(today).year;
  const monthName = CZECH_MONTHS_GEN[month - 1] ?? "";
  return year === currentYear
    ? `${day}. ${monthName}`
    : `${day}. ${monthName} ${year}`;
}

export function formatCzechDateShort(dateStr: string): string {
  const { year, month, day } = parseDateParts(dateStr);
  return `${day}. ${month}. ${year}`;
}

export function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
