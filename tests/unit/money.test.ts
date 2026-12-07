import { describe, expect, it } from "vitest";
import {
  addMinor,
  calculatePercent,
  formatMinorToDecimal,
  formatMoneyTR,
  parseDecimalToMinor,
  parseTurkishInputToMinor,
  subMinor,
} from "@/lib/financial/money";

describe("Para ve kuruş aritmetiği (BigInt)", () => {
  it("0.1 + 0.2 kayan nokta hatasını tamamen engeller", () => {
    const a = parseDecimalToMinor("0.10");
    const b = parseDecimalToMinor("0.20");
    expect(formatMinorToDecimal(addMinor(a, b))).toBe("0.30");
  });

  it("Türkçe virgüllü ve noktalı tutar girişlerini doğru kuruşa çevirir", () => {
    expect(parseTurkishInputToMinor("1.250,75")).toBe(125075n);
    expect(parseTurkishInputToMinor("₺5.000")).toBe(500000n);
    expect(parseTurkishInputToMinor("425.50")).toBe(42550n);
    expect(parseTurkishInputToMinor("99,9")).toBe(9990n);
  });

  it("geçersiz veya 2 ondalıktan fazla tutarları reddeder", () => {
    expect(() => parseDecimalToMinor("12.345")).toThrow();
    expect(() => parseTurkishInputToMinor("")).toThrow();
    expect(() => parseTurkishInputToMinor("abc")).toThrow();
  });

  it("büyük tutarları çıkarır ve tr-TR biçiminde formatlar", () => {
    const res = subMinor(
      parseDecimalToMinor("150000.00"),
      parseDecimalToMinor("49999.95"),
    );
    expect(formatMinorToDecimal(res)).toBe("100000.05");
    expect(formatMoneyTR(res, "TRY")).toBe("₺100.000,05");
    expect(formatMoneyTR(-res, "TRY")).toBe("-₺100.000,05");
  });

  it("yüzde hesabını tamsayı ölçeklemesiyle doğrular", () => {
    expect(calculatePercent(8000n, 10000n)).toBe(80);
    expect(calculatePercent(12500n, 10000n)).toBe(125);
    expect(calculatePercent(100n, 0n)).toBe(0);
  });
});
