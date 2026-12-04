"use client";

import React, { useEffect, useId, useState } from "react";
import { AlertCircle, CheckCircle2, Code2, Sparkles } from "lucide-react";
import { studyApi } from "@/services/api-client";

interface SelfHealingMermaidProps {
  title: string;
  code: string;
}

export function SelfHealingMermaid({ title, code }: SelfHealingMermaidProps) {
  const uniqueId = useId().replace(/:/g, "");
  const [svg, setSvg] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "repaired" | "fallback">("loading");
  const [showSource, setShowSource] = useState(false);
  const [activeCode, setActiveCode] = useState(code);

  useEffect(() => {
    let cancelled = false;

    async function renderSafely() {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({
          startOnLoad: false,
          theme: "dark",
          securityLevel: "strict",
          flowchart: { curve: "basis", htmlLabels: true },
        });

        try {
          await mermaid.parse(code);
          const rendered = await mermaid.render(`mmd-${uniqueId}`, code);
          if (!cancelled) {
            setSvg(rendered.svg);
            setActiveCode(code);
            setStatus("ok");
          }
          return;
        } catch (firstErr) {
          const errMsg = firstErr instanceof Error ? firstErr.message : String(firstErr);
          const repaired = await studyApi.repairMermaid(code, errMsg);
          await mermaid.parse(repaired.repairedCode);
          const rendered = await mermaid.render(`mmd-repaired-${uniqueId}`, repaired.repairedCode);
          if (!cancelled) {
            setSvg(rendered.svg);
            setActiveCode(repaired.repairedCode);
            setStatus("repaired");
          }
        }
      } catch {
        if (!cancelled) setStatus("fallback");
      }
    }

    renderSafely();
    return () => {
      cancelled = true;
    };
  }, [code, uniqueId]);

  const fallbackSteps = activeCode
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("flowchart") && !line.startsWith("graph"));

  return (
    <div className="my-2 overflow-hidden rounded-2xl border border-white/10 bg-black/35">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.04] px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f4dfa1]">
          <Sparkles className="h-3.5 w-3.5 text-[#e6c87a]" />
          <span>{title}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {(status === "ok" || status === "repaired") && (
            <span className="flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
              <CheckCircle2 className="h-3 w-3" /> Sơ đồ trực quan
            </span>
          )}
          <button
            onClick={() => setShowSource((v) => !v)}
            className="rounded-lg p-1 text-stone-400 hover:bg-white/10 hover:text-stone-100"
            title="Xem mã sơ đồ"
          >
            <Code2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="p-3">
        {status === "loading" && (
          <div className="py-5 text-center text-xs text-stone-400">Đang dựng sơ đồ minh họa...</div>
        )}

        {(status === "ok" || status === "repaired") && svg && (
          <div
            className="overflow-x-auto [&_svg]:mx-auto [&_svg]:max-h-72"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        )}

        {status === "fallback" && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1 text-[11px] font-medium text-amber-300">
              <AlertCircle className="h-3.5 w-3.5" />
              <span>Tóm tắt các bước chính:</span>
            </div>
            {fallbackSteps.map((step, i) => (
              <div key={i} className="rounded-lg bg-white/5 px-2.5 py-1.5 font-mono text-[11px] text-stone-200">
                {i + 1}. {step}
              </div>
            ))}
          </div>
        )}

        {showSource && (
          <pre className="mt-2 overflow-x-auto rounded-xl bg-black/60 p-2.5 font-mono text-[11px] text-stone-300">
            {activeCode}
          </pre>
        )}
      </div>
    </div>
  );
}
