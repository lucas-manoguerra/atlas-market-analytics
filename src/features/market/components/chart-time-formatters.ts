import type { Time } from "lightweight-charts";

function toDate(time: Time): Date {
  if (typeof time === "number") return new Date(time * 1_000);
  if (typeof time === "string") return new Date(time);
  return new Date(Date.UTC(time.year, time.month - 1, time.day));
}

export function formatChartTime(time: Time, timeZone: string, locale = "en-US", includeTime = true): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    year: "numeric",
    month: "short",
    day: "2-digit",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  }).format(toDate(time));
}

export function formatChartTick(time: Time, timeZone: string, locale = "en-US", includeTime = true): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    month: "short",
    day: "2-digit",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  }).format(toDate(time));
}

export function getChartTimeZones(): string[] {
  const supported = typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf("timeZone")
    : ["America/New_York", "America/Chicago", "America/Los_Angeles", "Europe/London", "Europe/Paris", "Asia/Tokyo", "Australia/Sydney"];
  return ["UTC", ...supported.filter((timeZone) => timeZone !== "UTC")];
}
