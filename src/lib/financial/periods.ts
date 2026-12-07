import {
  addMonths,
  format,
  getDaysInMonth,
  setDate,
  startOfDay,
  subDays,
  subMonths,
} from "date-fns";
import { toZonedTime, fromZonedTime } from "date-fns-tz";

export interface FiscalPeriod {
  /** Period identifier e.g. "2026-12" */
  key: string;
  /** Turkish human label e.g. "01.12.2026 - 31.12.2026" */
  label: string;
  /** Short Turkish month label e.g. "Ara 2026" */
  shortLabel: string;
  /** Inclusive UTC Date of period start (00:00:00 in user timezone) */
  startUtc: Date;
  /** Exclusive UTC Date of period end (00:00:00 of next period start in user timezone) */
  endExclusiveUtc: Date;
  /** Inclusive local YYYY-MM-DD start */
  startDateStr: string;
  /** Inclusive local YYYY-MM-DD end */
  endDateStr: string;
}

const TR_MONTHS_SHORT = [
  "Oca",
  "Şub",
  "Mar",
  "Nis",
  "May",
  "Haz",
  "Tem",
  "Ağu",
  "Eyl",
  "Eki",
  "Kas",
  "Ara",
] as const;

function clampedMonthDate(year: number, monthIndex: number, startDay: number): Date {
  const base = new Date(year, monthIndex, 1, 0, 0, 0, 0);
  const maxDay = getDaysInMonth(base);
  const clamped = Math.min(Math.max(1, startDay), maxDay);
  return startOfDay(setDate(base, clamped));
}

/**
 * Calculates the fiscal period containing `referenceDate` according to
 * `monthStartDay` (1..31) and user `timeZone` (default: Europe/Istanbul).
 */
export function getFiscalPeriod(
  referenceDate: Date,
  monthStartDay = 1,
  timeZone = "Europe/Istanbul",
): FiscalPeriod {
  const zonedRef = toZonedTime(referenceDate, timeZone);
  const refDayStart = startOfDay(zonedRef);

  const candidateStart = clampedMonthDate(
    refDayStart.getFullYear(),
    refDayStart.getMonth(),
    monthStartDay,
  );

  let periodStartLocal: Date;
  if (refDayStart >= candidateStart) {
    periodStartLocal = candidateStart;
  } else {
    const prevMonth = subMonths(
      new Date(refDayStart.getFullYear(), refDayStart.getMonth(), 1),
      1,
    );
    periodStartLocal = clampedMonthDate(
      prevMonth.getFullYear(),
      prevMonth.getMonth(),
      monthStartDay,
    );
  }

  const nextMonthRef = addMonths(
    new Date(periodStartLocal.getFullYear(), periodStartLocal.getMonth(), 1),
    1,
  );
  const periodEndExclusiveLocal = clampedMonthDate(
    nextMonthRef.getFullYear(),
    nextMonthRef.getMonth(),
    monthStartDay,
  );
  const periodEndInclusiveLocal = subDays(periodEndExclusiveLocal, 1);

  const startUtc = fromZonedTime(periodStartLocal, timeZone);
  const endExclusiveUtc = fromZonedTime(periodEndExclusiveLocal, timeZone);

  const shortMonth =
    TR_MONTHS_SHORT[periodStartLocal.getMonth()] ?? "Oca";

  return {
    key: format(periodStartLocal, "yyyy-MM-dd"),
    label: `${format(periodStartLocal, "dd.MM.yyyy")} - ${format(
      periodEndInclusiveLocal,
      "dd.MM.yyyy",
    )}`,
    shortLabel: `${shortMonth} ${periodStartLocal.getFullYear()}`,
    startUtc,
    endExclusiveUtc,
    startDateStr: format(periodStartLocal, "yyyy-MM-dd"),
    endDateStr: format(periodEndInclusiveLocal, "yyyy-MM-dd"),
  };
}

export function getPreviousFiscalPeriod(
  currentPeriod: FiscalPeriod,
  monthStartDay = 1,
  timeZone = "Europe/Istanbul",
): FiscalPeriod {
  const oneDayBeforeStart = new Date(currentPeriod.startUtc.getTime() - 1000);
  return getFiscalPeriod(oneDayBeforeStart, monthStartDay, timeZone);
}

export function getLastNFiscalPeriods(
  referenceDate: Date,
  count: number,
  monthStartDay = 1,
  timeZone = "Europe/Istanbul",
): FiscalPeriod[] {
  const periods: FiscalPeriod[] = [];
  let cursor = getFiscalPeriod(referenceDate, monthStartDay, timeZone);
  periods.push(cursor);
  for (let i = 1; i < count; i++) {
    cursor = getPreviousFiscalPeriod(cursor, monthStartDay, timeZone);
    periods.push(cursor);
  }
  return periods.reverse();
}

export function formatDateTR(
  dateInput: Date | string,
  timeZone = "Europe/Istanbul",
): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const zoned = toZonedTime(d, timeZone);
  return format(zoned, "dd.MM.yyyy");
}

export function formatDateTimeTR(
  dateInput: Date | string,
  timeZone = "Europe/Istanbul",
): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const zoned = toZonedTime(d, timeZone);
  return format(zoned, "dd.MM.yyyy HH:mm");
}
