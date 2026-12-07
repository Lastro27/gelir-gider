import { describe, expect, it } from "vitest";
import {
  buildSafeCsvContent,
  sanitizeSpreadsheetCell,
} from "@/lib/reports/export-sanitizer";

describe("CSV ve Excel formül enjeksiyonu koruması", () => {
  it("tehlikeli başlangıç karakterlerinin önüne tek tırnak ekler", () => {
    expect(sanitizeSpreadsheetCell("=CMD|'/C calc'!A0")).toBe("'=CMD|'/C calc'!A0");
    expect(sanitizeSpreadsheetCell("+1+1")).toBe("'+1+1");
    expect(sanitizeSpreadsheetCell("-2+3")).toBe("'-2+3");
    expect(sanitizeSpreadsheetCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(sanitizeSpreadsheetCell("\t=1+1")).toBe("'\t=1+1");
    expect(sanitizeSpreadsheetCell("  =HYPERLINK()")).toBe("'  =HYPERLINK()");
    expect(sanitizeSpreadsheetCell("Migros Market")).toBe("Migros Market");
  });

  it("UTF-8 BOM ve güvenli CSV çıktısı üretir", () => {
    const csv = buildSafeCsvContent(
      ["Alıcı", "Açıklama"],
      [["=EVIL()", "Normal, virgüllü"]],
    );
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("'=EVIL(),\"Normal, virgüllü\"");
  });
});
