import { addDays, addMonths, addWeeks, addYears, format, parseISO } from "date-fns";

export type RecurringFrequency = "daily" | "weekly" | "monthly" | "yearly";

export function advanceRecurringDate(
  currentDateStr: string,
  frequency: RecurringFrequency,
): string {
  const current = parseISO(currentDateStr);
  let next: Date;
  switch (frequency) {
    case "daily":
      next = addDays(current, 1);
      break;
    case "weekly":
      next = addWeeks(current, 1);
      break;
    case "monthly":
      next = addMonths(current, 1);
      break;
    case "yearly":
      next = addYears(current, 1);
      break;
  }
  return format(next, "yyyy-MM-dd");
}

export function buildOccurrenceKey(dueDateStr: string): string {
  return dueDateStr.slice(0, 10);
}

/**
 * Generates due occurrence dates (inclusive) within [rangeStartStr, rangeEndStr]
 * starting from `nextRunDateStr` up to optional `endDateStr`.
 */
export function listOccurrencesInRange(params: {
  nextRunDateStr: string;
  frequency: RecurringFrequency;
  endDateStr?: string | null;
  rangeStartStr: string;
  rangeEndStr: string;
  maxOccurrences?: number;
}): string[] {
  const {
    nextRunDateStr,
    frequency,
    endDateStr,
    rangeStartStr,
    rangeEndStr,
    maxOccurrences = 100,
  } = params;

  const dates: string[] = [];
  let cursor = nextRunDateStr;
  let guard = 0;

  while (cursor <= rangeEndStr && guard < maxOccurrences) {
    if (endDateStr && cursor > endDateStr) {
      break;
    }
    if (cursor >= rangeStartStr) {
      dates.push(cursor);
    }
    cursor = advanceRecurringDate(cursor, frequency);
    guard += 1;
  }

  return dates;
}
