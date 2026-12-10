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
  /** 8 décembre 2026 / December 8, 2026 */
  dateLong: { dateStyle: "long" },
  /** mar. / Tue */
  weekdayShort: { weekday: "short" },
  /** déc. / Dec */
  monthShort: { month: "short" },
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

const relativeFormats = new Map<Locale, Intl.RelativeTimeFormat>();

function relativeFormat(locale: Locale): Intl.RelativeTimeFormat {
  let format = relativeFormats.get(locale);
  if (!format) {
    format = new Intl.RelativeTimeFormat(locale, {
      numeric: "auto",
      style: "short",
    });
    relativeFormats.set(locale, format);
  }
  return format;
}

/** Age, in days, from which a relative date gives way to the calendar date. */
export const relativeDateMaxDays = 7;

const relativeSteps = [
  { unit: "minute", seconds: 60, below: 60 },
  { unit: "hour", seconds: 3600, below: 24 },
  { unit: "day", seconds: 86_400, below: relativeDateMaxDays },
] as const;

/**
 * Formats an ISO timestamp relative to `now` (epoch milliseconds): "now",
 * "3 min. ago", "yesterday"… From `relativeDateMaxDays` days on, the calendar
 * date. A timestamp ahead of `now` (clock drift between devices) reads "now".
 */
export function formatRelativeDate(
  iso: string,
  locale: Locale,
  now: number,
  timeZone?: string,
): string {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) {
    return "";
  }
  const seconds = Math.max(0, Math.floor((now - time) / 1000));
  if (seconds < 60) {
    return relativeFormat(locale).format(0, "second");
  }
  const step = relativeSteps.find(
    ({ seconds: size, below }) => seconds < size * below,
  );
  if (!step) {
    return formatDate(iso, locale, "date", timeZone);
  }
  return relativeFormat(locale).format(
    -Math.floor(seconds / step.seconds),
    step.unit,
  );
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
