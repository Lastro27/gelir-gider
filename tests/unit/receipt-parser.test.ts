import { describe, expect, it } from "vitest";
import { parseTurkishReceiptText } from "@/lib/ocr/receipt-parser";

describe("Türkçe Fiş OCR Ayrıştırıcısı", () => {
  const categories = [
    { id: "cat-market", name: "Market" },
    { id: "cat-food", name: "Yemek" },
    { id: "cat-car", name: "Araç" },
    { id: "cat-health", name: "Sağlık" },
    { id: "cat-other", name: "Diğer" },
  ];

  it("market fişinden işyeri, tarih, toplam tutar ve Market kategorisini doğru çıkarır", () => {
    const ocrText = `
      MİGROS TİCARET A.Ş.
      ATAŞEHİR ŞUBESİ
      TARİH: 04.12.2026
      SAAT: 14:35
      SÜT 1L             *42,50
      EKMEK              *15,00
      TOPKDV             *12,40
      TOPLAM             *1.250,75
      KREDİ KARTI        *1.250,75
    `;
    const res = parseTurkishReceiptText(ocrText, categories);
    expect(res.recipientName).toBe("MİGROS TİCARET A.Ş.");
    expect(res.dateTimeLocal).toBe("2026-12-04T14:35");
    expect(res.amountText).toBe("1250,75");
    expect(res.suggestedCategoryId).toBe("cat-market");
  });

  it("TOPKDV satırını toplam sanmaz, GENEL TOPLAM değerini seçer", () => {
    const ocrText = `
      SHELL PETROL A.Ş.
      06/12/2026 09:15
      MOTORİN 30 LT
      TOPKDV 310,00 TL
      GENEL TOPLAM 1860,00 TL
    `;
    const res = parseTurkishReceiptText(ocrText, categories);
    expect(res.recipientName).toBe("SHELL PETROL A.Ş.");
    expect(res.dateTimeLocal).toBe("2026-12-06T09:15");
    expect(res.amountText).toBe("1860,00");
    expect(res.suggestedCategoryId).toBe("cat-car");
  });

  it("restoran fişinde alt satıra kayan tutarı ve Yemek kategorisini yakalar", () => {
    const ocrText = `
      HOŞGELDİNİZ
      KAHVE DÜNYASI CAFE
      07-12-2026 16:05
      LATTE               145,00
      TOPLAM
      *325,50
    `;
    const res = parseTurkishReceiptText(ocrText, categories);
    expect(res.recipientName).toBe("KAHVE DÜNYASI CAFE");
    expect(res.dateTimeLocal).toBe("2026-12-07T16:05");
    expect(res.amountText).toBe("325,50");
    expect(res.suggestedCategoryId).toBe("cat-food");
  });

  it("COFFY gibi kahve/gıda fişlerinde tarih/saat ayrı satırda olsa bile Yemek kategorisini ve tutarı yakalar", () => {
    const ocrText = `
      COFFY
      MONAY GIDA SAN.VE TİC.LTD.ŞTİ.
      TARİH : 03/09/2024
      SAAT : 15:43:56
      KISIM %1 %01 *450,00
      TOPKDV *4,46
      TOPLAM *450,00
      NAKİT *450,00
    `;
    const res = parseTurkishReceiptText(ocrText, categories);
    expect(res.recipientName).toBe("COFFY");
    expect(res.dateTimeLocal).toBe("2024-09-03T15:43");
    expect(res.amountText).toBe("450,00");
    expect(res.suggestedCategoryId).toBe("cat-food");
  });
});
