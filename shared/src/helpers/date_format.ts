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
 * Formatters already built: creating an `Intl.DateTimeFormat` costs far
 * more than formatting with one, and a long note list formats a date per
 * row (SPEC §12).
 */
const dateFormats = new Map<string, Intl.DateTimeFormat>();

function dateFormat(
  locale: Locale,
  style: DateStyle,
  timeZone: string | undefined,
): Intl.DateTimeFormat {
  const key = `${locale}|${style}|${timeZone ?? ""}`;
  let format = dateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, {
      ...dateStyles[style],
      timeZone,
    });
    dateFormats.set(key, format);
  }
  return format;
}

/**
 * Formats an ISO timestamp in the application's locale (never the browser's),
 * in `timeZone` (IANA name) or the device's time zone when it is omitted.
 */
export function formatDate(
  iso: string,
  locale: Locale,
  style: DateStyle = "date",
  timeZone?: string,
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return dateFormat(locale, style, timeZone).format(date);
}

/** Time zone used when a user has none recorded yet. */
export const defaultTimeZone = "UTC";

/** Longest IANA time zone name accepted. */
export const maxTimeZoneLength = 64;

/** Whether `value` is an IANA time zone name known to the runtime. */
export function isTimeZone(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    value === "" ||
    value.length > maxTimeZoneLength
  ) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Calendar and clock figures of a moment. */
export interface ZonedParts {
  year: number;
  /** 1 to 12. */
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const zonedFormats = new Map<string, Intl.DateTimeFormat>();

function zonedFormat(timeZone: string): Intl.DateTimeFormat {
  let format = zonedFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      hourCycle: "h23",
    });
    zonedFormats.set(timeZone, format);
  }
  return format;
}

/**
 * Figures of `date` in `timeZone` (IANA name), or in the device's time zone
 * when it is omitted.
 */
export function zonedParts(date: Date, timeZone?: string): ZonedParts {
  if (timeZone === undefined) {
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      hour: date.getHours(),
      minute: date.getMinutes(),
      second: date.getSeconds(),
    };
  }
  const parts = Object.fromEntries(
    zonedFormat(timeZone)
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  const figure = (type: string) => Number.parseInt(parts[type] ?? "0", 10);
  return {
    year: figure("year"),
    month: figure("month"),
    day: figure("day"),
    hour: figure("hour"),
    minute: figure("minute"),
    second: figure("second"),
  };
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
