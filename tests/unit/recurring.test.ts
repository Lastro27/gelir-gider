import { describe, expect, it } from "vitest";
import {
  advanceRecurringDate,
  buildOccurrenceKey,
  listOccurrencesInRange,
} from "@/lib/financial/recurring";

describe("Tekrarlayan işlem kuralı tarih üretimi", () => {
  it("günlük, haftalık, aylık ve yıllık tarihleri doğru ilerletir", () => {
    expect(advanceRecurringDate("2026-12-04", "daily")).toBe("2026-12-05");
    expect(advanceRecurringDate("2026-12-04", "weekly")).toBe("2026-12-11");
    expect(advanceRecurringDate("2026-01-31", "monthly")).toBe("2026-02-28");
    expect(advanceRecurringDate("2026-12-04", "yearly")).toBe("2027-12-04");
  });

  it("belirli tarih aralığındaki oluşumları bitiş tarihini aşmadan listeler", () => {
    const occs = listOccurrencesInRange({
      nextRunDateStr: "2026-12-01",
      frequency: "weekly",
      endDateStr: "2026-12-20",
      rangeStartStr: "2026-12-01",
      rangeEndStr: "2026-12-31",
    });
    expect(occs).toEqual(["2026-12-01", "2026-12-08", "2026-12-15"]);
    expect(buildOccurrenceKey(occs[0]!)).toBe("2026-12-01");
  });
});
