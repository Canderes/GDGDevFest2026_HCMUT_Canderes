import { describe, expect, it } from "vitest";
import { parseAgentStreamEvent } from "../sse";
import { parseAgentStreamEvent as parseFromLibBarrel } from "../../lib/sse-schema";
import {
  ApiErrorEnvelopeSchema,
  AuthLoginResponseSchema,
  GenerateMockExamRequestSchema,
  computeHeatmapColor,
} from "../api";

describe("Shared SSE & Contract v2 Schemas", () => {
  it("exposes identical SSE parser via lib/sse-schema.ts barrel", () => {
    expect(parseFromLibBarrel).toBe(parseAgentStreamEvent);
  });

  it("parses valid ui_action HIGHLIGHT_GRAPH_NODES event", () => {
    const raw = JSON.stringify({
      type: "ui_action",
      action: "HIGHLIGHT_GRAPH_NODES",
      payload: { nodeIds: ["n_avl", "n_rbt"] },
    });
    const parsed = parseAgentStreamEvent(raw);
    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe("ui_action");
  });

  it("parses done event with camelCase usage fields per Contract v2", () => {
    const raw = JSON.stringify({
      type: "done",
      sessionId: "sess-1",
      usage: { inputTokens: 1200, outputTokens: 250, estimatedUsd: 0.0004 },
    });
    const parsed = parseAgentStreamEvent(raw);
    expect(parsed).toEqual({
      type: "done",
      sessionId: "sess-1",
      usage: { inputTokens: 1200, outputTokens: 250, estimatedUsd: 0.0004 },
    });
  });

  it("drops malformed or unknown SSE events safely without throwing", () => {
    expect(parseAgentStreamEvent("not-json")).toBeNull();
    expect(parseAgentStreamEvent(JSON.stringify({ type: "unknown_event" }))).toBeNull();
  });

  it("validates Contract v2 REST schemas (Auth, GenerateMockExam, ApiErrorEnvelope)", () => {
    expect(
      AuthLoginResponseSchema.parse({
        accessToken: "jwt-123",
        user: { id: "u-1", email: "sv@hcmut.edu.vn", displayName: "Sinh Viên" },
      }).tokenType
    ).toBe("bearer");

    expect(
      GenerateMockExamRequestSchema.safeParse({
        period: "midterm",
        difficulty: "sample_match",
        questionCount: 20,
        followSampleExam: true,
      }).success
    ).toBe(true);

    expect(
      ApiErrorEnvelopeSchema.safeParse({
        error: { code: "BUDGET_EXCEEDED", message: "Hard budget lock reached" },
      }).success
    ).toBe(true);
  });

  it("maps mastery score to exact Heatmap colors per Rule 04", () => {
    expect(computeHeatmapColor(0.35)).toBe("red");
    expect(computeHeatmapColor(0.5)).toBe("yellow");
    expect(computeHeatmapColor(0.79)).toBe("yellow");
    expect(computeHeatmapColor(0.8)).toBe("green");
  });
});
