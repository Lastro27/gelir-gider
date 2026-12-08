import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { format } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  formatMinorToDecimal,
  parseTurkishInputToMinor,
} from "@/lib/financial/money";

const requestSchema = z.object({
  text: z.string().trim().min(2, "İşlem metni çok kısa.").max(400),
  accounts: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      account_type: z.string(),
      currency: z.string(),
    }),
  ),
  categories: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      type: z.enum(["income", "expense"]),
    }),
  ),
});

interface ParsedAiEntry {
  mode: "expense" | "income" | "transfer";
  amount?: string | null;
  accountId?: string | null;
  toAccountId?: string | null;
  categoryId?: string | null;
  recipientName?: string | null;
  description?: string | null;
  date?: string | null;
  time?: string | null;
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
    return NextResponse.json(
      {
        ok: false,
        error: "GEMINI_API_KEY tanımlı değil. Vercel ve .env.local ayarlarını kontrol edin.",
      },
      { status: 400 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsedBody = requestSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      { ok: false, error: parsedBody.error.issues[0]?.message ?? "Geçersiz istek." },
      { status: 400 },
    );
  }

  const nowIstanbul = toZonedTime(new Date(), "Europe/Istanbul");
  const todayStr = format(nowIstanbul, "yyyy-MM-dd");
  const nowTimeStr = format(nowIstanbul, "HH:mm");

  const accountsList = parsedBody.data.accounts
    .map((a) => `${a.id} => ${a.name} (${a.account_type}, ${a.currency})`)
    .join("\n");
  const categoriesList = parsedBody.data.categories
    .map((c) => `${c.id} => ${c.name} (${c.type})`)
    .join("\n");

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: `Bugünün tarihi (Europe/Istanbul): ${todayStr}, saat: ${nowTimeStr}.
Kullanıcının yazdığı/söylediği Türkçe finansal işlem cümlesi: "${parsedBody.data.text}"

Kullanıcının hesapları:
${accountsList || "Hesap yok"}

Kullanıcının kategorileri:
${categoriesList}

Bu cümleyi JSON olarak ayrıştır:
- mode: "expense" (gider/harcama), "income" (gelir/maaş/tahsilat) veya "transfer" (hesaptan hesaba aktarım/kredi kartı borcu ödeme).
- amount: Sayısal tutar (ör. "1450.00"). Bulunamazsa null.
- accountId: Kullanıcının hesap listesinden en uygun hesabın UUID id'si (transferde kaynak hesap). Emin değilsen ilk uygun hesap id'si veya null.
- toAccountId: Sadece mode="transfer" ise hedef hesabın UUID id'si, değilse null.
- categoryId: mode="income" ise income kategorilerinden, mode="expense" ise expense kategorilerinden en uygun UUID id'si. mode="transfer" ise null.
- recipientName: İşyeri, kişi veya kaynak adı (ör. "Shell", "Migros", "ABC Şirket"). Yoksa null.
- description: Kısa özet açıklama. Yoksa null.
- date: YYYY-MM-DD (ör. "dün" dendi ise bir gün öncesi, belirtilmediyse "${todayStr}").
- time: HH:mm (belirtilmediyse "${nowTimeStr}").`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            mode: { type: Type.STRING, enum: ["expense", "income", "transfer"] },
            amount: { type: Type.STRING, nullable: true },
            accountId: { type: Type.STRING, nullable: true },
            toAccountId: { type: Type.STRING, nullable: true },
            categoryId: { type: Type.STRING, nullable: true },
            recipientName: { type: Type.STRING, nullable: true },
            description: { type: Type.STRING, nullable: true },
            date: { type: Type.STRING, nullable: true },
            time: { type: Type.STRING, nullable: true },
          },
          required: ["mode"],
        },
      },
    });

    if (!response.text) {
      return NextResponse.json(
        { ok: false, error: "Yapay zekâ yanıt üretemedi." },
        { status: 500 },
      );
    }

    const result = JSON.parse(response.text) as ParsedAiEntry;
    let amountText: string | null = null;
    if (result.amount) {
      try {
        const minor = parseTurkishInputToMinor(result.amount);
        if (minor > 0n) {
          amountText = formatMinorToDecimal(minor).replace(".", ",");
        }
      } catch {
        amountText = null;
      }
    }

    const datePart =
      result.date && /^\d{4}-\d{2}-\d{2}$/.test(result.date)
        ? result.date
        : todayStr;
    const timePart =
      result.time && /^\d{2}:\d{2}$/.test(result.time)
        ? result.time
        : nowTimeStr;

    return NextResponse.json({
      ok: true,
      data: {
        mode: result.mode,
        amountText,
        accountId: parsedBody.data.accounts.some(
          (a) => a.id === result.accountId,
        )
          ? result.accountId
          : null,
        toAccountId: parsedBody.data.accounts.some(
          (a) => a.id === result.toAccountId,
        )
          ? result.toAccountId
          : null,
        categoryId: parsedBody.data.categories.some(
          (c) => c.id === result.categoryId,
        )
          ? result.categoryId
          : null,
        recipientName: result.recipientName?.trim() || null,
        description: result.description?.trim() || null,
        dateTimeLocal: `${datePart}T${timePart}`,
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Doğal dil ayrıştırma sırasında bir hata oluştu." },
      { status: 500 },
    );
  }
}
