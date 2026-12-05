import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiClientError,
  MAX_BATCH_UPLOAD_FILES,
  MAX_UPLOAD_FILE_BYTES,
  createHttpStudyService,
  formatApiErrorMessage,
  setAuthToken,
} from "../api-client";
import type { AgentStreamEvent } from "@/contracts/sse";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("HTTP Study API Client — Contract v2 Alignment", () => {
  afterEach(() => {
    setAuthToken(null);
  });

  it("sends camelCase payloads and exact Contract v2 routes", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/login")) {
        return jsonResponse({
          accessToken: "jwt-token-v2",
          tokenType: "bearer",
          user: { id: "u1", email: "sv@hcmut.edu.vn", displayName: "SV" },
        });
      }
      if (url.endsWith("/api/v1/courses/co2003/search")) {
        expect(JSON.parse(String(init?.body))).toEqual({ query: "cay avl", topK: 6 });
        expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer jwt-token-v2");
        return jsonResponse([]);
      }
      if (url.endsWith("/api/v1/flashcards/due?courseId=co2003")) {
        return jsonResponse([]);
      }
      if (url.endsWith("/api/v1/mermaid/repair")) {
        expect(JSON.parse(String(init?.body))).toEqual({
          brokenCode: "graph TD\n A ->",
          parserError: "Syntax error",
        });
        return jsonResponse({ repairedCode: "flowchart TD\n A --> B" });
      }
      if (url.endsWith("/api/v1/courses/co2003/mock-exams/generate")) {
        expect(JSON.parse(String(init?.body))).toEqual({
          period: "midterm",
          difficulty: "sample_match",
          questionCount: 15,
          followSampleExam: true,
        });
        return jsonResponse({
          id: "ex-1",
          courseId: "co2003",
          title: "Midterm",
          durationMinutes: 25,
          questions: [],
          status: "READY",
          score: null,
          createdAt: "2026-12-05T00:00:00Z",
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const client = createHttpStudyService("http://localhost:8000", fetchMock);

    await client.login("sv@hcmut.edu.vn");
    await client.hybridSearch("co2003", "cay avl", 6);
    await client.getFlashcards("co2003");
    const repaired = await client.repairMermaid("graph TD\n A ->", "Syntax error");
    expect(repaired.repairedCode).toContain("flowchart TD");
    await client.generateMockExam("co2003", {
      period: "midterm",
      difficulty: "sample_match",
      questionCount: 15,
      followSampleExam: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("parses Contract v2 error envelopes (BUDGET_EXCEEDED, 429, 503) into friendly messages", async () => {
    const budgetFetch = vi.fn<typeof fetch>(async () =>
      jsonResponse(
        {
          error: {
            code: "BUDGET_EXCEEDED",
            message: "Monthly $5 budget cap reached",
          },
        },
        429
      )
    );

    const client = createHttpStudyService("http://localhost:8000", budgetFetch);
    await expect(client.getProfile()).rejects.toMatchObject({
      name: "ApiClientError",
      status: 429,
      code: "BUDGET_EXCEEDED",
    });

    const err = new ApiClientError("cap", { status: 429, code: "BUDGET_EXCEEDED" });
    expect(formatApiErrorMessage(err)).toMatch(/tiết kiệm ngân sách/i);

    const err503 = new ApiClientError("busy", { status: 503, code: "SERVICE_UNAVAILABLE" });
    expect(formatApiErrorMessage(err503)).toMatch(/quá tải/i);
  });

  it("streams Dual-Channel Typed SSE events with camelCase request body", async () => {
    const encoder = new TextEncoder();
    const ssePayload = [
      `data: ${JSON.stringify({ type: "status", message: "Thinking..." })}\n\n`,
      `data: ${JSON.stringify({
        type: "ui_action",
        action: "HIGHLIGHT_GRAPH_NODES",
        payload: { nodeIds: ["n_avl"] },
      })}\n\n`,
      `data: ${JSON.stringify({ type: "text_delta", delta: "Xin chào" })}\n\n`,
      `data: ${JSON.stringify({
        type: "done",
        sessionId: "s-1",
        usage: { inputTokens: 100, outputTokens: 20, estimatedUsd: 0.0001 },
      })}\n\n`,
    ].join("");

    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
      expect(JSON.parse(String(init?.body))).toEqual({
        channel: "qna",
        message: "Giải thích AVL",
        activeNodeIds: ["n_avl"],
      });
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode(ssePayload));
          controller.close();
        },
      });
      return new Response(stream, { status: 200, headers: { "Content-Type": "text/event-stream" } });
    });

    const client = createHttpStudyService("http://localhost:8000", fetchMock);
    const events: AgentStreamEvent[] = [];
    await client.streamAgentChat("co2003", "Giải thích AVL", ["n_avl"], (e) => events.push(e), {
      channel: "qna",
    });

    expect(events.map((e) => e.type)).toEqual(["status", "ui_action", "text_delta", "done"]);
  });

  it("enforces ISS-002 batch upload limits (<= 10 files, <= 15MB/file)", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = createHttpStudyService("http://localhost:8000", fetchMock);

    const tooMany = Array.from({ length: MAX_BATCH_UPLOAD_FILES + 1 }, (_, i) => ({
      name: `slide_${i}.pdf`,
      size: 1024,
    }));
    await expect(client.uploadDocumentBatch("co2003", tooMany)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });

    await expect(
      client.uploadDocument("co2003", { name: "huge.pdf", size: MAX_UPLOAD_FILE_BYTES + 1 }, "auto")
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("remaps server multipart rejected[].index back to original selection indices (PR #3 acceptance)", async () => {
    // User selects [>15 MiB, 81-page PDF (duplicate name), valid PDF]
    // Backend receives [81-page PDF (idx 0), valid PDF (idx 1)] and rejects idx 0.
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      expect(String(input)).toContain("/api/v1/courses/co2003/documents/batch");
      return jsonResponse(
        {
          items: [
            {
              id: "doc-ok",
              courseId: "co2003",
              docType: "slides",
              filename: "ok.pdf",
              sha256Hash: "abc123",
              pageCount: 12,
              status: "UPLOADED",
              failedStep: null,
              errorMessage: null,
              createdAt: "2026-12-05T00:00:00Z",
            },
          ],
          rejected: [
            { index: 0, filename: "dup.pdf", code: "TOO_MANY_PAGES", reason: "Vượt giới hạn 80 trang" },
          ],
        },
        202
      );
    });

    const client = createHttpStudyService("http://localhost:8000", fetchMock);
    const result = await client.uploadDocumentBatch("co2003", [
      { name: "dup.pdf", size: MAX_UPLOAD_FILE_BYTES + 1 }, // original index 0 (client rejected)
      { name: "dup.pdf", size: 4096 }, // original index 1 (server multipart index 0 -> remapped to 1!)
      { name: "ok.pdf", size: 2048 }, // original index 2 (accepted)
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.items).toHaveLength(1);
    expect(result.rejected).toEqual([
      { index: 0, filename: "dup.pdf", code: "FILE_TOO_LARGE", reason: "Vượt giới hạn 15MB/tệp" },
      { index: 1, filename: "dup.pdf", code: "TOO_MANY_PAGES", reason: "Vượt giới hạn 80 trang" },
    ]);
  });

  it("remaps error.details.rejected[].index when backend rejects all remaining files (422/503)", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Không có tệp hợp lệ nào được tiếp nhận.",
            details: {
              rejected: [{ index: 0, filename: "dup.pdf", code: "TOO_MANY_PAGES", reason: "Vượt 80 trang" }],
            },
          },
        },
        422
      )
    );

    const client = createHttpStudyService("http://localhost:8000", fetchMock);
    await expect(
      client.uploadDocumentBatch("co2003", [
        { name: "dup.pdf", size: MAX_UPLOAD_FILE_BYTES + 1 },
        { name: "dup.pdf", size: 4096 },
      ])
    ).rejects.toMatchObject({
      status: 422,
      code: "VALIDATION_ERROR",
      details: {
        rejected: [
          { index: 0, filename: "dup.pdf", code: "FILE_TOO_LARGE" },
          { index: 1, filename: "dup.pdf", code: "TOO_MANY_PAGES" },
        ],
      },
    });
  });
});
