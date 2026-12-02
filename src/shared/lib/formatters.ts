function formatAssetAmount(
  value: number,
  maximumFractionDigits: number,
  minimumFractionDigits: number,
): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(value);
}

export function formatCurrency(
  value: number,
  options: { currency?: string; maximumFractionDigits?: number } = {},
): string {
  const { currency = "USD", maximumFractionDigits = 2 } = options;
  const minimumFractionDigits = Math.min(2, maximumFractionDigits);

  if (!/^[A-Z]{3}$/.test(currency)) {
    return `${currency} ${formatAssetAmount(value, maximumFractionDigits, minimumFractionDigits)}`;
  }

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits,
      maximumFractionDigits,
    }).format(value);
  } catch {
    return `${currency} ${formatAssetAmount(value, maximumFractionDigits, minimumFractionDigits)}`;
  }
}

export function formatCompactCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPercent(value: number): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}
