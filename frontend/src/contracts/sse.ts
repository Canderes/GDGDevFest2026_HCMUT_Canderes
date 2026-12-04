import { z } from "zod";

/**
 * Dual-Channel Typed SSE Event Contract — Mapped 1:1 with specs/00-shared-contracts.md
 * Never parse raw text with regex to control UI; validate every SSE frame with Zod.
 */

export const UiActionTypeSchema = z.enum([
  "HIGHLIGHT_GRAPH_NODES",
  "OPEN_FLASHCARD_DECK",
  "OPEN_MOCK_EXAM",
  "PROPOSE_SCHEDULE",
  "PROPOSE_FLASHCARDS",
  "RENDER_MERMAID",
]);
export type UiActionType = z.infer<typeof UiActionTypeSchema>;

export const AgentStreamEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("status"),
    message: z.string(),
  }),
  z.object({
    type: z.literal("tool_start"),
    tool: z.string(),
    args: z.record(z.unknown()),
  }),
  z.object({
    type: z.literal("tool_result"),
    tool: z.string(),
    ok: z.boolean(),
    summary: z.string(),
  }),
  z.object({
    type: z.literal("ui_action"),
    action: UiActionTypeSchema,
    payload: z.record(z.unknown()),
  }),
  z.object({
    type: z.literal("citation"),
    items: z.array(
      z.object({
        file: z.string(),
        page: z.number().int(),
        snippet: z.string(),
      })
    ),
  }),
  z.object({
    type: z.literal("text_delta"),
    delta: z.string(),
  }),
  z.object({
    type: z.literal("error"),
    code: z.string(),
    message: z.string(),
    recoverable: z.boolean(),
  }),
  z.object({
    type: z.literal("done"),
    sessionId: z.string(),
    usage: z.object({
      inputTokens: z.number().int(),
      outputTokens: z.number().int(),
      estimatedUsd: z.number(),
    }),
  }),
]);

export type AgentStreamEvent = z.infer<typeof AgentStreamEventSchema>;

export function parseAgentStreamEvent(rawJson: string): AgentStreamEvent | null {
  try {
    const parsed = JSON.parse(rawJson);
    const result = AgentStreamEventSchema.safeParse(parsed);
    if (!result.success) {
      console.warn("[SSE Contract Warning] Invalid event dropped:", result.error.flatten());
      return null;
    }
    return result.data;
  } catch {
    return null;
  }
}
