/**
 * Upscales and contrast-normalizes a receipt image on an offscreen canvas
 * so Tesseract.js can read low-resolution thermal receipts accurately.
 */
export async function preprocessReceiptForOcr(file: File): Promise<Blob> {
  if (typeof document === "undefined" || typeof createImageBitmap === "undefined") {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    try {
      const targetMinWidth = 1200;
      const scale =
        bitmap.width < targetMinWidth
          ? Math.min(4, targetMinWidth / bitmap.width)
          : 1;
      const width = Math.round(bitmap.width * scale);
      const height = Math.round(bitmap.height * scale);

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, width, height);

      const imageData = ctx.getImageData(0, 0, width, height);
      const data = imageData.data;

      // Grayscale + contrast stretching (2nd..98th percentile approximation via min/max)
      let minLum = 255;
      let maxLum = 0;
      const lums = new Uint8Array(width * height);

      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        const lum = Math.round(
          0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!,
        );
        lums[p] = lum;
        if (lum < minLum) minLum = lum;
        if (lum > maxLum) maxLum = lum;
      }

      const range = Math.max(1, maxLum - minLum);
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        const stretched = Math.round(((lums[p]! - minLum) / range) * 255);
        // Mild S-curve contrast boost for thermal paper text
        const boosted =
          stretched < 135
            ? Math.max(0, Math.round(stretched * 0.7))
            : Math.min(255, Math.round(135 + (stretched - 135) * 1.35));
        data[i] = boosted;
        data[i + 1] = boosted;
        data[i + 2] = boosted;
        data[i + 3] = 255;
      }

      ctx.putImageData(imageData, 0, 0);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png"),
      );
      return blob ?? file;
    } finally {
      bitmap.close();
    }
  } catch {
    return file;
  }
}
