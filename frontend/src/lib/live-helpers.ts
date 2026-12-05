import { DocStatus, DocumentItem, JournalEntry } from "@/contracts/api";

export interface IngestionStageMeta {
  label: string;
  progressPercent: number;
  tone: "amber" | "emerald" | "rose";
}

export const INGESTION_STAGE_META: Record<DocStatus, IngestionStageMeta> = {
  UPLOADED: { label: "Đã tải lên", progressPercent: 18, tone: "amber" },
  PARSING_PAGES: { label: "Đang tách trang PDF", progressPercent: 40, tone: "amber" },
  EMBEDDING_CHUNKS: { label: "Đang lập chỉ mục vector", progressPercent: 68, tone: "amber" },
  EXTRACTING_GRAPH: { label: "Đang dựng Bản đồ Tri thức", progressPercent: 88, tone: "amber" },
  READY: { label: "Sẵn sàng", progressPercent: 100, tone: "emerald" },
  FAILED: { label: "Lỗi xử lý", progressPercent: 100, tone: "rose" },
};

const IN_PROGRESS_STATUSES = new Set<DocStatus>([
  "UPLOADED",
  "PARSING_PAGES",
  "EMBEDDING_CHUNKS",
  "EXTRACTING_GRAPH",
]);

export function isDocumentInProgress(status: DocStatus): boolean {
  return IN_PROGRESS_STATUSES.has(status);
}

export function hasActiveIngestion(docs: DocumentItem[]): boolean {
  return docs.some((d) => isDocumentInProgress(d.status));
}

export function formatRejectedCodeLabel(code?: string): string {
  switch (code) {
    case "FILE_TOO_LARGE":
      return "Quá 15MB";
    case "TOO_MANY_PAGES":
      return "Quá 80 trang";
    case "INVALID_PDF":
      return "PDF lỗi";
    case "BUDGET_EXCEEDED":
      return "Chạm hạn mức";
    case "UPSTREAM_AI_ERROR":
      return "AI tạm bận";
    case "STORAGE_ERROR":
      return "Lỗi lưu trữ";
    default:
      return "Bị từ chối";
  }
}

export interface ExamTrendPoint {
  id: string;
  attemptIndex: number;
  label: string;
  shortDate: string;
  score: number; // Normalized 0..10
  deltaFromPrev: number | null;
  confidenceLevel: number | null;
}

export function buildExamTrendPoints(entries: JournalEntry[]): ExamTrendPoint[] {
  const scored = entries
    .filter((e) => e.entryType === "exam_reflection" && typeof e.scoreSnapshot === "number")
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return scored.map((entry, idx) => {
    const raw = entry.scoreSnapshot as number;
    const score = Number(Math.min(10, Math.max(0, raw)).toFixed(2));
    const prev = idx > 0 ? Math.min(10, Math.max(0, scored[idx - 1].scoreSnapshot as number)) : null;
    const deltaFromPrev = prev !== null ? Number((score - prev).toFixed(2)) : null;
    const shortDate = entry.createdAt ? entry.createdAt.slice(5, 10) : `#${idx + 1}`;
    return {
      id: entry.id,
      attemptIndex: idx + 1,
      label: entry.title,
      shortDate,
      score,
      deltaFromPrev,
      confidenceLevel: entry.confidenceLevel ?? null,
    };
  });
}
