import {
  parseTurkishReceiptText,
  type ParsedReceiptResult,
} from "./receipt-parser";

export async function scanReceiptImage(
  file: File,
  expenseCategories: ReadonlyArray<{ id: string; name: string }>,
  onProgress?: (percent: number) => void,
): Promise<ParsedReceiptResult> {
  const { createWorker } = await import("tesseract.js");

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
    const {
      data: { text },
    } = await worker.recognize(file);
    return parseTurkishReceiptText(text, expenseCategories);
  } finally {
    await worker.terminate();
  }
}
