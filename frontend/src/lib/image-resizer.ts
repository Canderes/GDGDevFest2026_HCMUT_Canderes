/**
 * Client-side Image Resizer for Multimodal Uploads (Socratic Snap / QnA).
 * Enforces Rule 04 & SPEC 2.5: max width 1024px, JPEG 80% to minimize token cost & bandwidth.
 */

export const MAX_UPLOAD_IMAGE_WIDTH = 1024;
export const DEFAULT_JPEG_QUALITY = 0.8;

export interface ScaledDimensions {
  width: number;
  height: number;
  wasResized: boolean;
}

export interface ResizedImageResult {
  file: File;
  width: number;
  height: number;
  originalSize: number;
  compressedSize: number;
  wasResized: boolean;
}

export interface ImageResizeOptions {
  maxWidth?: number;
  quality?: number;
}

export function computeScaledDimensions(
  width: number,
  height: number,
  maxWidth: number = MAX_UPLOAD_IMAGE_WIDTH
): ScaledDimensions {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error("Kích thước ảnh không hợp lệ.");
  }
  if (!Number.isFinite(maxWidth) || maxWidth <= 0) {
    throw new Error("Giới hạn chiều rộng tối đa không hợp lệ.");
  }

  if (width <= maxWidth) {
    return {
      width: Math.round(width),
      height: Math.round(height),
      wasResized: false,
    };
  }

  const ratio = maxWidth / width;
  return {
    width: Math.round(maxWidth),
    height: Math.max(1, Math.round(height * ratio)),
    wasResized: true,
  };
}

export function toJpegFilename(originalName: string): string {
  const base = originalName.replace(/\.[^/.]+$/, "").trim() || "image";
  return `${base}.jpg`;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Không thể đọc tệp ảnh này. Vui lòng chọn ảnh PNG, JPG hoặc WEBP."));
    };
    img.src = url;
  });
}

export async function resizeImageForUpload(
  file: File,
  options: ImageResizeOptions = {}
): Promise<ResizedImageResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Chỉ hỗ trợ tệp hình ảnh (PNG, JPG, WEBP).");
  }

  const maxWidth = options.maxWidth ?? MAX_UPLOAD_IMAGE_WIDTH;
  const quality = options.quality ?? DEFAULT_JPEG_QUALITY;

  if (typeof document === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    throw new Error("Trình duyệt không hỗ trợ xử lý ảnh cục bộ.");
  }

  const img = await loadImageElement(file);
  const { width, height, wasResized } = computeScaledDimensions(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    maxWidth
  );

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Không thể khởi tạo bộ vẽ Canvas để nén ảnh.");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error("Nén ảnh JPEG thất bại."));
      },
      "image/jpeg",
      quality
    );
  });

  const resizedFile = new File([blob], toJpegFilename(file.name), {
    type: "image/jpeg",
    lastModified: Date.now(),
  });

  return {
    file: resizedFile,
    width,
    height,
    originalSize: file.size,
    compressedSize: resizedFile.size,
    wasResized,
  };
}
