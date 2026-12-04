import { describe, expect, it } from "vitest";
import { parseAgentStreamEvent } from "../sse";
import { computeHeatmapColor } from "../api";

describe("Shared SSE & Heatmap Contracts", () => {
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

  it("drops malformed or unknown SSE events safely without throwing", () => {
    expect(parseAgentStreamEvent("not-json")).toBeNull();
    expect(parseAgentStreamEvent(JSON.stringify({ type: "unknown_event" }))).toBeNull();
  });

  it("maps mastery score to exact Heatmap colors per Rule 04", () => {
    expect(computeHeatmapColor(0.35)).toBe("red");
    expect(computeHeatmapColor(0.5)).toBe("yellow");
    expect(computeHeatmapColor(0.79)).toBe("yellow");
    expect(computeHeatmapColor(0.8)).toBe("green");
  });
});
