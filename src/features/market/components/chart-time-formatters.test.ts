import { describe, expect, it } from "vitest";
import { formatChartTick, formatChartTime, getChartTimeZones } from "./chart-time-formatters";

describe("chart time formatters", () => {
  it("formats timestamps in the selected IANA timezone", () => {
    const timestamp = Math.floor(Date.UTC(2026, 11, 3, 15, 30) / 1_000);
    expect(formatChartTime(timestamp as never, "America/Argentina/Buenos_Aires")).toContain("12:30");
    expect(formatChartTime(timestamp as never, "UTC")).toContain("15:30");
    expect(formatChartTick(timestamp as never, "UTC")).toContain("Dec");
    expect(formatChartTick(timestamp as never, "UTC", "en-US", false)).not.toContain("15:30");
  });

  it("includes UTC and available IANA zones", () => {
    const zones = getChartTimeZones();
    expect(zones[0]).toBe("UTC");
    expect(zones).toContain("America/New_York");
  });
});
