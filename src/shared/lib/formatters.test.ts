import { describe, expect, it } from "vitest";
import { formatCompactCurrency, formatCurrency, formatPercent } from "./formatters";

describe("formatters", () => {
  it("formats ISO currency codes with a stable locale", () => {
    expect(formatCurrency(1234.5)).toBe("$1,234.50");
  });

  it("formats non-ISO quote assets without pretending they are USD", () => {
    expect(formatCurrency(59_731.97, { currency: "USDT" })).toBe("USDT 59,731.97");
  });

  it("supports currency precision above two digits for FX quotes", () => {
    expect(formatCurrency(1.0842, { maximumFractionDigits: 4 })).toBe("$1.0842");
  });

  it("supports zero decimal places for volume and market capitalization", () => {
    expect(formatCurrency(1_250_000, { maximumFractionDigits: 0 })).toBe("$1,250,000");
    expect(formatCurrency(1_250_000, { currency: "USDT", maximumFractionDigits: 0 })).toBe("USDT 1,250,000");
  });

  it("formats compact market values", () => {
    expect(formatCompactCurrency(1_250_000)).toContain("$1.25M");
  });

  it("formats positive, negative and zero percentages", () => {
    expect(formatPercent(2.4)).toBe("+2.40%");
    expect(formatPercent(-0.7)).toBe("-0.70%");
    expect(formatPercent(0)).toBe("0.00%");
  });
});
