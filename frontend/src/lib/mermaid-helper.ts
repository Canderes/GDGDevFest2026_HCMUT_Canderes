/**
 * Self-Healing Mermaid Execution Helper (Rule 04 & SPEC 2.4):
 * 1. Parse + render directly.
 * 2. On syntax error, invoke /api/v1/mermaid/repair AT MOST ONCE, then parse + render.
 * 3. On second failure, gracefully degrade to structured step cards (never show raw red error).
 */

export interface MermaidRenderDeps {
  id: string;
  parse: (source: string) => Promise<unknown>;
  render: (renderId: string, source: string) => Promise<{ svg: string }>;
  repair: (brokenCode: string, parserError: string) => Promise<{ repairedCode: string }>;
}

export type MermaidRenderOutcome =
  | { status: "ok"; svg: string; code: string; steps: string[] }
  | { status: "repaired"; svg: string; code: string; steps: string[] }
  | { status: "fallback"; svg: null; code: string; steps: string[] };

const HEADER_PATTERN = /^(flowchart|graph|sequenceDiagram|stateDiagram|classDiagram|erDiagram|mindmap)\b/i;

export function extractMermaidFallbackSteps(code: string): string[] {
  return code
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("%%") && !HEADER_PATTERN.test(line));
}

export async function renderMermaidWithSelfHealing(
  code: string,
  deps: MermaidRenderDeps
): Promise<MermaidRenderOutcome> {
  const trimmed = code.trim();
  if (!trimmed) {
    return { status: "fallback", svg: null, code: "", steps: [] };
  }

  try {
    await deps.parse(trimmed);
    const rendered = await deps.render(`mmd-${deps.id}`, trimmed);
    return {
      status: "ok",
      svg: rendered.svg,
      code: trimmed,
      steps: extractMermaidFallbackSteps(trimmed),
    };
  } catch (firstErr) {
    const errMsg = firstErr instanceof Error ? firstErr.message : String(firstErr);
    let candidateCode = trimmed;

    try {
      const repaired = await deps.repair(trimmed, errMsg);
      candidateCode = (repaired?.repairedCode ?? "").trim();
      if (!candidateCode) {
        return {
          status: "fallback",
          svg: null,
          code: trimmed,
          steps: extractMermaidFallbackSteps(trimmed),
        };
      }

      await deps.parse(candidateCode);
      const rendered = await deps.render(`mmd-repaired-${deps.id}`, candidateCode);
      return {
        status: "repaired",
        svg: rendered.svg,
        code: candidateCode,
        steps: extractMermaidFallbackSteps(candidateCode),
      };
    } catch {
      const fallbackCode = candidateCode || trimmed;
      return {
        status: "fallback",
        svg: null,
        code: fallbackCode,
        steps: extractMermaidFallbackSteps(fallbackCode),
      };
    }
  }
}
