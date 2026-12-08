import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { createClient } from "@/lib/supabase/server";
import {
  formatMinorToDecimal,
  parseTurkishInputToMinor,
} from "@/lib/financial/money";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

interface CategoryOption {
  id: string;
  name: string;
}

interface GeminiReceiptJson {
  amount?: string | null;
  date?: string | null;
  time?: string | null;
  merchant?: string | null;
  categoryName?: string | null;
  description?: string | null;
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ ok: false, error: "Yetkisiz erişim." }, { status: 401 });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({
      ok: false,
      fallback: true,
      reason: "GEMINI_API_KEY tanımlı değil.",
    });
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  const categoriesRaw = formData?.get("categories");

  if (!(file instanceof File)) {
    return NextResponse.json(
      { ok: false, error: "Fiş dosyası bulunamadı." },
      { status: 400 },
    );
  }

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return NextResponse.json(
      { ok: false, error: "Desteklenmeyen dosya türü." },
      { status: 400 },
    );
  }

  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json(
      { ok: false, error: "Dosya boyutu 5 MB sınırını aşıyor." },
      { status: 400 },
    );
  }

  let categories: CategoryOption[] = [];
  if (typeof categoriesRaw === "string") {
    try {
      const parsed = JSON.parse(categoriesRaw) as CategoryOption[];
      if (Array.isArray(parsed)) categories = parsed;
    } catch {
      categories = [];
    }
  }

  const categoryListText =
    categories.length > 0
      ? categories.map((c) => c.name).join(", ")
      : "Market, Fatura, Kira, Ulaşım, Yemek, Sağlık, Eğlence, Alışveriş, Eğitim, Araç, Sigorta, Tatil, Diğer";

  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const base64 = bytes.toString("base64");

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: [
        {
          inlineData: {
            data: base64,
            mimeType: file.type,
          },
        },
        `Sen bir Türkçe fiş ve fatura okuma uzmanısın. Görseldeki fişi incele ve JSON döndür:
- amount: Müşterinin ödediği nihai genel toplam tutar (ör. "450.00"). Türk POS fişlerindeki baştaki '*' işaretini yoksay (ör. "*450,00" -> "450.00"). KDV/TOPKDV veya ara toplamı değil, TOPLAM / GENEL TOPLAM / NAKİT / KREDİ KARTI tutarını al. Okunamıyorsa null.
- date: Fiş tarihi YYYY-MM-DD formatında (ör. 03/09/2024 -> "2024-09-03"). Yoksa null.
- time: Fiş saati 24 saatlik HH:mm formatında (ör. 15:43:56 -> "15:43"). Yoksa null.
- merchant: İşyeri / marka adı (ör. "COFFY", "MİGROS"). Yoksa null.
- categoryName: Şu listeden en uygun tek kategori adını seç: [${categoryListText}].
- description: Fiş içeriğini özetleyen 2-4 kelimelik kısa Türkçe açıklama (ör. "Kahve ve içecek").`,
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            amount: { type: Type.STRING, nullable: true },
            date: { type: Type.STRING, nullable: true },
            time: { type: Type.STRING, nullable: true },
            merchant: { type: Type.STRING, nullable: true },
            categoryName: { type: Type.STRING, nullable: true },
            description: { type: Type.STRING, nullable: true },
          },
        },
      },
    });

    const text = response.text;
    if (!text) {
      return NextResponse.json({ ok: false, fallback: true });
    }

    const parsed = JSON.parse(text) as GeminiReceiptJson;

    let amountText: string | null = null;
    if (parsed.amount) {
      try {
        const minor = parseTurkishInputToMinor(parsed.amount);
        if (minor > 0n) {
          amountText = formatMinorToDecimal(minor).replace(".", ",");
        }
      } catch {
        amountText = null;
      }
    }

    let dateTimeLocal: string | null = null;
    if (parsed.date && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)) {
      const timePart =
        parsed.time && /^\d{2}:\d{2}$/.test(parsed.time) ? parsed.time : "12:00";
      dateTimeLocal = `${parsed.date}T${timePart}`;
    }

    const suggestedCategoryId = parsed.categoryName
      ? (categories.find(
          (c) => c.name.toLowerCase() === parsed.categoryName!.toLowerCase(),
        )?.id ?? null)
      : null;

    return NextResponse.json({
      ok: true,
      engine: "gemini",
      data: {
        amountText,
        dateTimeLocal,
        recipientName: parsed.merchant?.trim() || null,
        suggestedCategoryId,
        description: parsed.description?.trim() || null,
      },
    });
  } catch {
    return NextResponse.json({
      ok: false,
      fallback: true,
      reason: "Gemini OCR geçici olarak yanıt vermedi.",
    });
  }
}
