export interface ParsedReceiptResult {
  amountText: string | null;
  dateTimeLocal: string | null;
  recipientName: string | null;
  suggestedCategoryId: string | null;
  description?: string | null;
  rawText: string;
}

const MONEY_TOKEN_REGEX =
  /(?:[*₺TLtl\s]*)(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+,\d{2}|\d+\.\d{2})\b/g;

const EXCLUDED_TOTAL_LINE_REGEX =
  /\b(KDV|TOPKDV|TOP\s*KDV|MATRAH|ARA\s*TOPLAM|ARATOPLAM|İNDİRİM|INDIRIM|ISKONTO|İSKONTO)\b/i;

const TOTAL_LINE_REGEX =
  /\b(GENEL\s*TOPLAM|TOPLAM|TOP\s*TUTAR|ÖDENECEK|ODENECEK|ÖDEME|ODEME|TUTAR|KREDİ\s*KARTI|KREDI\s*KARTI|NAKİT|NAKIT)\b/i;

const PRIORITY_TOTAL_REGEX = /\b(GENEL\s*TOPLAM|TOPLAM|ÖDENECEK|ODENECEK)\b/i;

const DATE_REGEX =
  /\b(0?[1-9]|[12]\d|3[01])\s*[./-]\s*(0?[1-9]|1[0-2])\s*[./-]\s*(20\d{2})\b/;
const TIME_REGEX = /\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/;

const SKIP_MERCHANT_LINE_REGEX =
  /\b(HOŞGELDİNİZ|HOSGELDINIZ|BİLGİ\s*FİŞİ|BILGI\s*FISI|MALİ\s*DEĞERİ|VERGİ\s*DAİRESİ|VERGI\s*DAIRESI|V\.?D\.?|VKN|TCKN|MERSİS|MERSIS|TARİH|TARIH|SAAT|FİŞ\s*NO|FIS\s*NO|FATURA|BELGE\s*NO|TEL|FAX|E-ARŞİV|E-ARSIV|TEŞEKKÜR)\b/i;

const CATEGORY_KEYWORDS: Array<{ categoryName: string; keywords: RegExp }> = [
  {
    categoryName: "Market",
    keywords:
      /\b(MİGROS|MIGROS|BİM|BIM|A101|ŞOK|SOK|CARREFOUR|FILE|FİLE|METRO|GROSS|MARKET|SÜPERMARKET|SUPERMARKET|BAKKAL|MANAV|KASAP)\b/i,
  },
  {
    categoryName: "Yemek",
    keywords:
      /\b(RESTORAN|RESTAURANT|CAFE|KAFE|KAHVE|COFFEE|COFFY|ESPRESSO|LATTE|STARBUCKS|BURGER|PİZZA|PIZZA|DÖNER|DONER|KEBAP|LOKANTA|BÖREK|BOREK|FIRIN|PASTANE|PASTA|TATLI|GIDA|YEMEKSEPETİ|GETİR\s*YEMEK)\b/i,
  },
  {
    categoryName: "Araç",
    keywords:
      /\b(SHELL|OPET|BP|PETROL\s*OFİSİ|PETROL\s*OFISI|TOTALENERGIES|AYTEMİZ|AKARYAKIT|BENZİN|MOTORİN|OTOPARK|OTO\s*YIKAMA)\b/i,
  },
  {
    categoryName: "Sağlık",
    keywords:
      /\b(ECZANE|HASTANE|KLİNİK|KLINIK|POLİKLİNİK|POLIKLINIK|OPTİK|OPTIK|MEDİKAL|MEDIKAL|DİŞ|SAĞLIK)\b/i,
  },
  {
    categoryName: "Ulaşım",
    keywords:
      /\b(İETT|IETT|METRO|OTOBÜS|OTOBUS|TAKSI|TAKSİ|UBER|BİTAKSİ|BITAKSI|BİLET|BILET|HAVALİMANI|THY|PEGASUS|TCDD|HGS|OGS)\b/i,
  },
  {
    categoryName: "Fatura",
    keywords:
      /\b(TURKCELL|VODAFONE|TÜRK\s*TELEKOM|TURK\s*TELEKOM|İGDAŞ|IGDAS|İSKİ|ISKI|BEDAŞ|BEDAS|CK\s*BOĞAZİÇİ|ENERJİSA|ENERJISA|DOĞALGAZ|ELEKTRİK|SU\s*FATURA)\b/i,
  },
  {
    categoryName: "Alışveriş",
    keywords:
      /\b(LC\s*WAIKIKI|LCW|ZARA|MANGO|H&M|DEFACTO|KOTON|DECATHLON|TEKNOSA|MEDIAMARKT|VATAN|KOÇTAŞ|KOCTAS|IKEA|TRENDYOL|HEPSİBURADA)\b/i,
  },
  {
    categoryName: "Eğlence",
    keywords:
      /\b(SİNEMA|SINEMA|CINEMAXIMUM|PARİBU|TİYATRO|TIYATRO|KONSER|MÜZE|MUZE|OYUN)\b/i,
  },
  {
    categoryName: "Eğitim",
    keywords:
      /\b(KİTAP|KITAP|KIRTASİYE|KIRTASIYE|D&R|KURS|OKUL|ÜNİVERSİTE|UNIVERSITE)\b/i,
  },
];

function parseMoneyToken(token: string): { minor: number; formattedTR: string } | null {
  let normalized = token.replace(/\s+/g, "");
  if (normalized.includes(",")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0 || num >= 1_000_000) {
    return null;
  }
  const minor = Math.round(num * 100);
  const whole = Math.floor(minor / 100);
  const frac = String(minor % 100).padStart(2, "0");
  return {
    minor,
    formattedTR: `${whole},${frac}`,
  };
}

function extractAmountsFromLine(line: string): Array<{ minor: number; formattedTR: string }> {
  const results: Array<{ minor: number; formattedTR: string }> = [];
  MONEY_TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = MONEY_TOKEN_REGEX.exec(line)) !== null) {
    const raw = match[1];
    if (!raw) continue;
    const parsed = parseMoneyToken(raw);
    if (parsed) results.push(parsed);
  }
  return results;
}

/**
 * Parses raw OCR text from a Turkish receipt into structured transaction fields.
 */
export function parseTurkishReceiptText(
  rawText: string,
  expenseCategories: ReadonlyArray<{ id: string; name: string }>,
): ParsedReceiptResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  // 1. Tutar çıkarımı
  let amountText: string | null = null;
  let bestPriorityMinor = -1;
  let bestFallbackMinor = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (EXCLUDED_TOTAL_LINE_REGEX.test(line)) continue;

    if (TOTAL_LINE_REGEX.test(line)) {
      let candidates = extractAmountsFromLine(line);
      if (candidates.length === 0 && i + 1 < lines.length) {
        candidates = extractAmountsFromLine(lines[i + 1]!);
      }
      if (candidates.length > 0) {
        const picked = candidates[candidates.length - 1]!;
        if (PRIORITY_TOTAL_REGEX.test(line)) {
          if (picked.minor > bestPriorityMinor) {
            bestPriorityMinor = picked.minor;
            amountText = picked.formattedTR;
          }
        } else if (bestPriorityMinor < 0 && picked.minor > bestFallbackMinor) {
          bestFallbackMinor = picked.minor;
          amountText = picked.formattedTR;
        }
      }
    }
  }

  // Anahtar kelime eşleşmezse fişin alt yarısındaki en büyük geçerli tutarı al
  if (!amountText && lines.length > 0) {
    const startIdx = Math.floor(lines.length / 3);
    let maxMinor = 0;
    for (let i = startIdx; i < lines.length; i++) {
      const line = lines[i]!;
      if (EXCLUDED_TOTAL_LINE_REGEX.test(line)) continue;
      for (const c of extractAmountsFromLine(line)) {
        if (c.minor > maxMinor) {
          maxMinor = c.minor;
          amountText = c.formattedTR;
        }
      }
    }
  }

  // 2. Tarih ve saat çıkarımı
  let dateTimeLocal: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const dateMatch = DATE_REGEX.exec(line);
    if (dateMatch) {
      const day = dateMatch[1]!.padStart(2, "0");
      const month = dateMatch[2]!.padStart(2, "0");
      const year = dateMatch[3]!;
      let hour = "12";
      let minute = "00";

      const lineWithoutDate = line.replace(dateMatch[0], " ");
      const timeMatch =
        TIME_REGEX.exec(lineWithoutDate) ??
        (i + 1 < lines.length ? TIME_REGEX.exec(lines[i + 1]!) : null);
      if (timeMatch) {
        hour = timeMatch[1]!.padStart(2, "0");
        minute = timeMatch[2]!;
      }

      dateTimeLocal = `${year}-${month}-${day}T${hour}:${minute}`;
      break;
    }
  }

  // 3. İşyeri / Alıcı çıkarımı (üst satırlardan anlamlı ilk satır)
  let recipientName: string | null = null;
  for (const line of lines.slice(0, 6)) {
    if (line.length < 3) continue;
    if (/^[\d\s.,:/-]+$/.test(line)) continue;
    if (SKIP_MERCHANT_LINE_REGEX.test(line)) continue;
    recipientName = line.replace(/\s{2,}/g, " ").slice(0, 80);
    break;
  }

  // 4. Kategori önerisi
  let suggestedCategoryId: string | null = null;
  const fullNormalized = rawText;
  for (const rule of CATEGORY_KEYWORDS) {
    if (rule.keywords.test(fullNormalized)) {
      const matched = expenseCategories.find(
        (c) => c.name.toLowerCase() === rule.categoryName.toLowerCase(),
      );
      if (matched) {
        suggestedCategoryId = matched.id;
        break;
      }
    }
  }

  return {
    amountText,
    dateTimeLocal,
    recipientName,
    suggestedCategoryId,
    rawText,
  };
}
