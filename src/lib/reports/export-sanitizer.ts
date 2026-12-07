const FORMULA_TRIGGER_CHARS = new Set(["=", "+", "-", "@", "\t", "\r"]);

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel injection) by prefixing
 * dangerous leading characters with a single apostrophe (`'`).
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const raw = String(value);
  if (raw.length === 0) return "";

  const firstChar = raw[0]!;
  const trimmedStartChar = raw.trimStart()[0];

  if (
    FORMULA_TRIGGER_CHARS.has(firstChar) ||
    (trimmedStartChar && FORMULA_TRIGGER_CHARS.has(trimmedStartChar))
  ) {
    return `'${raw}`;
  }
  return raw;
}

function escapeCsvField(cellValue: unknown): string {
  const safe = sanitizeSpreadsheetCell(cellValue);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Builds a UTF-8 BOM CSV string safe against Excel/Google Sheets formula execution.
 */
export function buildSafeCsvContent(
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
): string {
  const lines = [
    headers.map(escapeCsvField).join(","),
    ...rows.map((row) => row.map(escapeCsvField).join(",")),
  ];
  return `\uFEFF${lines.join("\r\n")}`;
}
