import { describe, expect, it } from "vitest";
import {
  DEFAULT_JPEG_QUALITY,
  MAX_UPLOAD_IMAGE_WIDTH,
  computeScaledDimensions,
  resizeImageForUpload,
  toJpegFilename,
} from "../image-resizer";

describe("Client Image Resizer (Rule 04 & SPEC 2.5)", () => {
  it("uses 1024px max width and 0.8 JPEG quality defaults", () => {
    expect(MAX_UPLOAD_IMAGE_WIDTH).toBe(1024);
    expect(DEFAULT_JPEG_QUALITY).toBe(0.8);
  });

  it("scales down wide images while preserving exact aspect ratio", () => {
    const scaled = computeScaledDimensions(2048, 1024);
    expect(scaled).toEqual({ width: 1024, height: 512, wasResized: true });

    const oddRatio = computeScaledDimensions(3000, 2000);
    expect(oddRatio).toEqual({ width: 1024, height: 683, wasResized: true });
  });

  it("never upscales images already within maxWidth", () => {
    expect(computeScaledDimensions(800, 600)).toEqual({
      width: 800,
      height: 600,
      wasResized: false,
    });
    expect(computeScaledDimensions(1024, 768)).toEqual({
      width: 1024,
      height: 768,
      wasResized: false,
    });
  });

  it("throws on invalid zero or negative dimensions", () => {
    expect(() => computeScaledDimensions(0, 600)).toThrow();
    expect(() => computeScaledDimensions(800, -10)).toThrow();
    expect(() => computeScaledDimensions(800, 600, 0)).toThrow();
  });

  it("normalizes output filename extension to .jpg", () => {
    expect(toJpegFilename("bai_giai_tich_phan.PNG")).toBe("bai_giai_tich_phan.jpg");
    expect(toJpegFilename("handwriting.webp")).toBe("handwriting.jpg");
    expect(toJpegFilename("no_extension")).toBe("no_extension.jpg");
  });

  it("rejects non-image files cleanly before touching DOM canvas", async () => {
    const pdfFile = new File(["%PDF-1.4"], "notes.pdf", { type: "application/pdf" });
    await expect(resizeImageForUpload(pdfFile)).rejects.toThrow(/hình ảnh/i);
  });
});
