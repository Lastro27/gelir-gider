import { preprocessReceiptForOcr } from "./preprocess-image";
import {
  parseTurkishReceiptText,
  type ParsedReceiptResult,
} from "./receipt-parser";

export async function scanReceiptImage(
  file: File,
  expenseCategories: ReadonlyArray<{ id: string; name: string }>,
  onProgress?: (percent: number) => void,
): Promise<ParsedReceiptResult> {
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
    return parseTurkishReceiptText(text, expenseCategories);
  } finally {
    await worker.terminate();
  }
}
