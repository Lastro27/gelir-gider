import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { createClient } from "@/lib/supabase/server";
import { buildAiFinancialContext } from "@/lib/ai/finance-context";

export async function POST() {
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

  try {
    const context = await buildAiFinancialContext();
    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: `Aşağıdaki finansal özete dayanarak kullanıcı için kişiselleştirilmiş aylık finansal karne ve somut tasarruf planı üret:\n${JSON.stringify(context, null, 2)}`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summaryTitle: { type: Type.STRING },
            overview: { type: Type.STRING },
            healthScore: { type: Type.INTEGER },
            highlights: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            warnings: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            savingsPlan: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  category: { type: Type.STRING },
                  action: { type: Type.STRING },
                  estimatedMonthlySaving: { type: Type.STRING },
                },
                required: ["category", "action", "estimatedMonthlySaving"],
              },
            },
          },
          required: [
            "summaryTitle",
            "overview",
            "healthScore",
            "highlights",
            "warnings",
            "savingsPlan",
          ],
        },
      },
    });

    if (!response.text) {
      return NextResponse.json(
        { ok: false, error: "Aylık plan oluşturulamadı." },
        { status: 500 },
      );
    }

    const plan = JSON.parse(response.text);
    return NextResponse.json({ ok: true, plan });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Aylık özet ve tasarruf planı oluşturulamadı." },
      { status: 500 },
    );
  }
}
