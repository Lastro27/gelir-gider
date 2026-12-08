import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { buildAiFinancialContext } from "@/lib/ai/finance-context";

const chatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(1500),
      }),
    )
    .min(1)
    .max(20),
});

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
        error: "GEMINI_API_KEY tanımlı değil. Lütfen Vercel ve .env.local içine ekleyin.",
      },
      { status: 400 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Geçersiz sohbet mesajı." },
      { status: 400 },
    );
  }

  try {
    const context = await buildAiFinancialContext();
    const ai = new GoogleGenAI({ apiKey });

    const conversationText = parsed.data.messages
      .map((m) => `${m.role === "user" ? "Kullanıcı" : "Asistan"}: ${m.content}`)
      .join("\n\n");

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: `Aşağıdaki sohbet geçmişindeki son soruyu yanıtla:\n\n${conversationText}`,
      config: {
        systemInstruction: `Sen Kasa Finans uygulamasının kişisel finans danışmanısın. Yalnızca Türkçe, net, somut ve rakamlara dayalı yanıt ver.
Kullanıcının canlı finansal verileri (JSON):
${JSON.stringify(context, null, 2)}

Kurallar:
- Yalnızca yukarıdaki gerçek verilerden konuş; veri olmayan konularda sayı uydurma.
- Kredi kartı borç ödemelerinin transfer olduğunu ve çift gider sayılmadığını bil.
- Kısa maddeler ve uygulanabilir öneriler sun.`,
      },
    });

    const reply = response.text?.trim();
    if (!reply) {
      return NextResponse.json(
        { ok: false, error: "Asistan yanıt üretemedi." },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, reply });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Yapay zekâ asistanına şu an ulaşılamıyor." },
      { status: 500 },
    );
  }
}
