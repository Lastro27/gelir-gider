import { preprocessReceiptForOcr } from "./preprocess-image";
import {
  parseTurkishReceiptText,
  type ParsedReceiptResult,
} from "./receipt-parser";

export interface ReceiptScanOutcome extends ParsedReceiptResult {
  engine: "gemini" | "tesseract";
}

export async function scanReceiptImage(
  file: File,
  expenseCategories: ReadonlyArray<{ id: string; name: string }>,
  onProgress?: (percent: number) => void,
): Promise<ReceiptScanOutcome> {
  // 1. Öncelikle sunucu tarafında Gemini Vision API dene (GEMINI_API_KEY varsa en yüksek doğruluk)
  try {
    onProgress?.(25);
    const body = new FormData();
    body.append("file", file);
    body.append(
      "categories",
      JSON.stringify(expenseCategories.map((c) => ({ id: c.id, name: c.name }))),
    );

    const response = await fetch("/api/ocr/receipt", {
      method: "POST",
      body,
    });

    if (response.ok) {
      const json = (await response.json()) as {
        ok: boolean;
        engine?: "gemini";
        data?: {
          amountText: string | null;
          dateTimeLocal: string | null;
          recipientName: string | null;
          suggestedCategoryId: string | null;
          description?: string | null;
        };
      };

      if (json.ok && json.data) {
        onProgress?.(100);
        return {
          ...json.data,
          rawText: "",
          engine: "gemini",
        };
      }
    }
  } catch {
    // Gemini kullanılamıyorsa tarayıcı içi Tesseract fallback'e geç
  }

  // 2. Fallback: Tarayıcı içi ücretsiz Tesseract.js OCR (yalnızca görsellerde)
  if (file.type === "application/pdf") {
    return {
      amountText: null,
      dateTimeLocal: null,
      recipientName: null,
      suggestedCategoryId: null,
      description: null,
      rawText: "",
      engine: "tesseract",
    };
  }

  const [{ createWorker }, processedBlob] = await Promise.all([
    import("tesseract.js"),
    preprocessReceiptForOcr(file),
  ]);

  const worker = await createWorker("tur", 1, {
    logger: (msg: { status?: string; progress?: number }) => {
      if (
        msg.status === "recognizing text" &&
        typeof msg.progress === "number" &&
        onProgress
      ) {
        onProgress(Math.round(msg.progress * 100));
      }
    },
  });

  try {
    await worker.setParameters({
      preserve_interword_spaces: "1",
    });
    const {
      data: { text },
    } = await worker.recognize(processedBlob);
    return {
      ...parseTurkishReceiptText(text, expenseCategories),
      engine: "tesseract",
    };
  } finally {
    await worker.terminate();
  }
}
