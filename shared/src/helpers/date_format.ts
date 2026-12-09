import type { Locale } from "../entities.js";

export const dateStyles = {
  /** 8 déc. 2026 / Dec 8, 2026 */
  date: { dateStyle: "medium" },
  /** 8 déc. 2026, 14:05 / Dec 8, 2026, 2:05 PM */
  dateTime: { dateStyle: "medium", timeStyle: "short" },
  /** 08/12/2026 / 12/08/2026 */
  short: { dateStyle: "short" },
  /** 14:05 / 2:05 PM */
  time: { timeStyle: "short" },
  /** mardi / Tuesday */
  weekday: { weekday: "long" },
  /** décembre / December */
  month: { month: "long" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

export type DateStyle = keyof typeof dateStyles;

/**
 * Formats an ISO timestamp in the application's locale (never the browser's).
 */
export function formatDate(
  iso: string,
  locale: Locale,
  style: DateStyle = "date",
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat(locale, dateStyles[style]).format(date);
}

/**
 * Calendar day `DD/MM/YYYY` used in conflict copies titles (SPEC §6).
 */
export function formatDayStamp(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/**
 * Calendar day `YYYY-MM-DD` of a moment in the device's time zone, for
 * machine-facing names such as export archives.
 */
export function formatIsoDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
