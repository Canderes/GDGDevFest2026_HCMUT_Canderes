import { describe, expect, it } from "vitest";
import { DocumentItem, JournalEntry } from "@/contracts/api";
import {
  INGESTION_STAGE_META,
  buildExamTrendPoints,
  formatRejectedCodeLabel,
  hasActiveIngestion,
  isDocumentInProgress,
} from "../live-helpers";

function makeDoc(status: DocumentItem["status"]): DocumentItem {
  return {
    id: `doc-${status}`,
    courseId: "co2003",
    docType: "slides",
    filename: "Slide.pdf",
    sha256Hash: "abc123",
    pageCount: 20,
    status,
    failedStep: status === "FAILED" ? "EMBEDDING_CHUNKS" : null,
    errorMessage: status === "FAILED" ? "Upstream timeout" : null,
    createdAt: "2026-12-05T10:00:00Z",
  };
}

describe("Live Integration Helpers — Ingestion Polling & Exam Trend Chart", () => {
  it("identifies active ingestion statuses accurately for polling trigger", () => {
    expect(isDocumentInProgress("UPLOADED")).toBe(true);
    expect(isDocumentInProgress("PARSING_PAGES")).toBe(true);
    expect(isDocumentInProgress("EMBEDDING_CHUNKS")).toBe(true);
    expect(isDocumentInProgress("EXTRACTING_GRAPH")).toBe(true);
    expect(isDocumentInProgress("READY")).toBe(false);
    expect(isDocumentInProgress("FAILED")).toBe(false);

    expect(hasActiveIngestion([makeDoc("READY"), makeDoc("FAILED")])).toBe(false);
    expect(hasActiveIngestion([makeDoc("READY"), makeDoc("EXTRACTING_GRAPH")])).toBe(true);
    expect(INGESTION_STAGE_META.EXTRACTING_GRAPH.progressPercent).toBeGreaterThan(
      INGESTION_STAGE_META.PARSING_PAGES.progressPercent
    );
  });

  it("maps Contract v2.1 batch rejected codes to concise Vietnamese labels", () => {
    expect(formatRejectedCodeLabel("FILE_TOO_LARGE")).toBe("Quá 15MB");
    expect(formatRejectedCodeLabel("TOO_MANY_PAGES")).toBe("Quá 80 trang");
    expect(formatRejectedCodeLabel("INVALID_PDF")).toBe("PDF lỗi");
    expect(formatRejectedCodeLabel("BUDGET_EXCEEDED")).toBe("Chạm hạn mức");
    expect(formatRejectedCodeLabel("UPSTREAM_AI_ERROR")).toBe("AI tạm bận");
  });

  it("builds chronologically sorted 0..10 exam trend points with exact score deltas", () => {
    const journals: JournalEntry[] = [
      {
        id: "j-onboarding",
        courseId: "co2003",
        mockExamId: null,
        entryType: "onboarding_baseline",
        title: "Khởi tạo",
        contentMd: "Baseline",
        scoreSnapshot: null,
        confidenceLevel: 3,
        mistakeTags: [],
        aiInsight: null,
        createdAt: "2026-12-01T08:00:00Z",
      },
      {
        id: "j-2",
        courseId: "co2003",
        mockExamId: "ex-2",
        entryType: "exam_reflection",
        title: "Đề 2",
        contentMd: "Tốt hơn",
        scoreSnapshot: 8.5,
        confidenceLevel: 4,
        mistakeTags: [],
        aiInsight: null,
        createdAt: "2026-12-05T10:00:00Z",
      },
      {
        id: "j-1",
        courseId: "co2003",
        mockExamId: "ex-1",
        entryType: "exam_reflection",
        title: "Đề 1",
        contentMd: "Cần ôn AVL",
        scoreSnapshot: 6.0,
        confidenceLevel: 3,
        mistakeTags: ["AVL"],
        aiInsight: null,
        createdAt: "2026-12-03T10:00:00Z",
      },
    ];

    const points = buildExamTrendPoints(journals);
    expect(points).toHaveLength(2);
    expect(points[0]).toMatchObject({
      id: "j-1",
      attemptIndex: 1,
      score: 6,
      deltaFromPrev: null,
      shortDate: "12-03",
    });
    expect(points[1]).toMatchObject({
      id: "j-2",
      attemptIndex: 2,
      score: 8.5,
      deltaFromPrev: 2.5,
      shortDate: "12-05",
    });
  });
});
