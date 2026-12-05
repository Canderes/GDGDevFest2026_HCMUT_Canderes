import { describe, expect, it, vi } from "vitest";
import {
  extractMermaidFallbackSteps,
  renderMermaidWithSelfHealing,
} from "../mermaid-helper";

describe("Self-Healing Mermaid Helper (Rule 04 & SPEC 2.4)", () => {
  it("renders valid Mermaid code immediately without calling repair", async () => {
    const parse = vi.fn().mockResolvedValue(true);
    const render = vi.fn().mockResolvedValue({ svg: "<svg>ok</svg>" });
    const repair = vi.fn();

    const code = `flowchart TD\n  A["Start"] --> B["End"]`;
    const result = await renderMermaidWithSelfHealing(code, {
      id: "test1",
      parse,
      render,
      repair,
    });

    expect(result.status).toBe("ok");
    expect(result.svg).toBe("<svg>ok</svg>");
    expect(repair).not.toHaveBeenCalled();
    expect(parse).toHaveBeenCalledTimes(1);
    expect(render).toHaveBeenCalledTimes(1);
  });

  it("repairs broken Mermaid syntax with AT MOST 1 repair call and renders repaired SVG", async () => {
    const broken = `flowchart TD\n  A[Broken --> B`;
    const fixed = `flowchart TD\n  A["Fixed"] --> B["Done"]`;

    const parse = vi
      .fn()
      .mockRejectedValueOnce(new Error("Parse error on line 2"))
      .mockResolvedValueOnce(true);
    const render = vi.fn().mockResolvedValue({ svg: "<svg>repaired</svg>" });
    const repair = vi.fn().mockResolvedValue({ repairedCode: fixed });

    const result = await renderMermaidWithSelfHealing(broken, {
      id: "test2",
      parse,
      render,
      repair,
    });

    expect(result.status).toBe("repaired");
    expect(result.svg).toBe("<svg>repaired</svg>");
    expect(result.code).toBe(fixed);
    expect(repair).toHaveBeenCalledTimes(1);
    expect(repair).toHaveBeenCalledWith(broken, "Parse error on line 2");
  });

  it("falls back to clean structured step cards if repaired code still fails (max 1 repair)", async () => {
    const broken = `flowchart TD\n  %% comment\n  A["Bước 1"] --> B["Bước 2"]`;
    const stillBroken = `flowchart TD\n  A["Bước 1"] --> B["Bước 2"]\n  B --> C["Bước 3"]`;

    const parse = vi.fn().mockRejectedValue(new Error("Syntax still invalid"));
    const render = vi.fn();
    const repair = vi.fn().mockResolvedValue({ repairedCode: stillBroken });

    const result = await renderMermaidWithSelfHealing(broken, {
      id: "test3",
      parse,
      render,
      repair,
    });

    expect(result.status).toBe("fallback");
    expect(result.svg).toBeNull();
    expect(repair).toHaveBeenCalledTimes(1);
    expect(render).not.toHaveBeenCalled();
    expect(result.steps).toEqual([`A["Bước 1"] --> B["Bước 2"]`, `B --> C["Bước 3"]`]);
  });

  it("degrades to fallback safely when repair endpoint itself throws (e.g. BUDGET_EXCEEDED / 503)", async () => {
    const parse = vi.fn().mockRejectedValue(new Error("Invalid syntax"));
    const render = vi.fn();
    const repair = vi.fn().mockRejectedValue(new Error("BUDGET_EXCEEDED"));

    const result = await renderMermaidWithSelfHealing(`graph LR\n  X --> Y`, {
      id: "test4",
      parse,
      render,
      repair,
    });

    expect(result.status).toBe("fallback");
    expect(result.svg).toBeNull();
    expect(result.steps).toEqual(["X --> Y"]);
    expect(repair).toHaveBeenCalledTimes(1);
  });

  it("strips headers and Mermaid comments when extracting fallback steps", () => {
    const steps = extractMermaidFallbackSteps(`flowchart LR\n  %% ignore me\n  \n  A --> B\n  B --> C`);
    expect(steps).toEqual(["A --> B", "B --> C"]);
  });
});
