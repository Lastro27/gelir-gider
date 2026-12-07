const DECIMAL_PATTERN = /^(-)?(\d+)(?:\.(\d{1,2}))?$/;

/**
 * Parses a canonical decimal string or safe number (max 2 decimal places)
 * into minor units (kuruş) as BigInt without floating-point arithmetic.
 */
export function parseDecimalToMinor(value: string | number): bigint {
  const raw = typeof value === "number" ? value.toFixed(2) : value.trim();
  if (!raw) {
    throw new Error("Tutar boş olamaz.");
  }

  const match = DECIMAL_PATTERN.exec(raw);
  if (!match) {
    throw new Error(`Geçersiz tutar formatı: "${raw}"`);
  }

  const sign = match[1] === "-" ? -1n : 1n;
  const whole = BigInt(match[2] ?? "0");
  const fracRaw = (match[3] ?? "").padEnd(2, "0");
  const frac = BigInt(fracRaw);

  return sign * (whole * 100n + frac);
}

/**
 * Parses Turkish user input ("1.250,50", "5000,75", "5000.75", "5.000")
 * into minor units (kuruş) as BigInt.
 */
export function parseTurkishInputToMinor(rawInput: string): bigint {
  let cleaned = rawInput
    .replace(/₺/g, "")
    .replace(/\bTRY\b/gi, "")
    .replace(/\bTL\b/gi, "")
    .replace(/\s+/g, "")
    .trim();

  if (!cleaned) {
    throw new Error("Tutar giriniz.");
  }

  if (cleaned.includes(",")) {
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (cleaned.includes(".")) {
    const parts = cleaned.split(".");
    if (parts.length > 2 || (parts[1] && parts[1].length > 2)) {
      cleaned = cleaned.replace(/\./g, "");
    }
  }

  return parseDecimalToMinor(cleaned);
}

/**
 * Formats minor units (kuruş) back to canonical SQL NUMERIC(14,2) string.
 */
export function formatMinorToDecimal(minor: bigint): string {
  const negative = minor < 0n;
  const abs = negative ? -minor : minor;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${frac}`;
}

export function addMinor(a: bigint, b: bigint): bigint {
  return a + b;
}

export function subMinor(a: bigint, b: bigint): bigint {
  return a - b;
}

export function absMinor(a: bigint): bigint {
  return a < 0n ? -a : a;
}

export function sumMinor(values: ReadonlyArray<bigint>): bigint {
  let total = 0n;
  for (const val of values) {
    total += val;
  }
  return total;
}

/**
 * Computes percentage (0..100+) rounded to 1 decimal place using integer scaling.
 */
export function calculatePercent(partMinor: bigint, totalMinor: bigint): number {
  if (totalMinor <= 0n) return 0;
  const scaled = (partMinor * 1000n) / totalMinor;
  return Number(scaled) / 10;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  TRY: "₺",
  USD: "$",
  EUR: "€",
  GBP: "£",
};

export function getCurrencySymbol(currency = "TRY"): string {
  return CURRENCY_SYMBOLS[currency.toUpperCase()] ?? currency.toUpperCase();
}

/**
 * Formats minor units or canonical decimal strings in Turkish locale (tr-TR).
 */
export function formatMoneyTR(
  value: bigint | string | number,
  currency = "TRY",
): string {
  const minor =
    typeof value === "bigint" ? value : parseDecimalToMinor(value);
  const negative = minor < 0n;
  const abs = negative ? -minor : minor;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, "0");

  const wholeFormatted = new Intl.NumberFormat("tr-TR").format(whole);
  const symbol = getCurrencySymbol(currency);

  return `${negative ? "-" : ""}${symbol}${wholeFormatted},${frac}`;
}
