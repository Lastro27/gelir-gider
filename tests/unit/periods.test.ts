import { describe, expect, it } from "vitest";
import {
  getFiscalPeriod,
  getLastNFiscalPeriods,
  getPreviousFiscalPeriod,
} from "@/lib/financial/periods";

describe("Mali dönem ve saat dilimi sınırları", () => {
  it("month_start_day = 15 iken 14 Aralık tarihini 15 Kasım - 14 Aralık dönemine alır", () => {
    const ref = new Date("2026-12-14T12:00:00+03:00");
    const period = getFiscalPeriod(ref, 15, "Europe/Istanbul");
    expect(period.startDateStr).toBe("2026-11-15");
    expect(period.endDateStr).toBe("2026-12-14");
  });

  it("month_start_day = 15 iken 15 Aralık tarihini yeni döneme alır", () => {
    const ref = new Date("2026-12-15T00:05:00+03:00");
    const period = getFiscalPeriod(ref, 15, "Europe/Istanbul");
    expect(period.startDateStr).toBe("2026-12-15");
    expect(period.endDateStr).toBe("2027-01-14");
  });

  it("month_start_day = 31 iken Şubat ayı için güvenli kırpma uygular", () => {
    const ref = new Date("2026-03-10T10:00:00+03:00");
    const period = getFiscalPeriod(ref, 31, "Europe/Istanbul");
    expect(period.startDateStr).toBe("2026-02-28");
    expect(period.endDateStr).toBe("2026-03-30");
  });

  it("önceki mali dönem ve son 6 dönemi sıralı üretir", () => {
    const curr = getFiscalPeriod(
      new Date("2026-12-04T10:00:00+03:00"),
      1,
      "Europe/Istanbul",
    );
    const prev = getPreviousFiscalPeriod(curr, 1, "Europe/Istanbul");
    expect(prev.startDateStr).toBe("2026-11-01");
    expect(prev.endDateStr).toBe("2026-11-30");

    const six = getLastNFiscalPeriods(
      new Date("2026-12-04T10:00:00+03:00"),
      6,
      1,
      "Europe/Istanbul",
    );
    expect(six).toHaveLength(6);
    expect(six[0]?.startDateStr).toBe("2026-07-01");
    expect(six[5]?.startDateStr).toBe("2026-12-01");
  });
});
