"use client";

import React from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Flame } from "lucide-react";
import { ConceptNode } from "@/contracts/api";

export interface ConceptFlowData extends Record<string, unknown> {
  concept: ConceptNode;
  isHighlighted: boolean;
  isSelected: boolean;
}

export type ConceptFlowNode = Node<ConceptFlowData, "conceptNode">;

const HEATMAP_STYLES = {
  red: {
    border: "border-rose-400/65",
    bg: "bg-[#1a1114]/90",
    badge: "bg-rose-500/20 text-rose-200",
    bar: "bg-rose-400",
    label: "Cần củng cố",
  },
  yellow: {
    border: "border-[#e6c87a]/65",
    bg: "bg-[#19170f]/90",
    badge: "bg-[#e6c87a]/20 text-[#f4dfa1]",
    bar: "bg-[#e6c87a]",
    label: "Đang ôn",
  },
  green: {
    border: "border-emerald-400/55",
    bg: "bg-[#0f1a14]/90",
    badge: "bg-emerald-500/20 text-emerald-200",
    bar: "bg-emerald-400",
    label: "Đã vững",
  },
};

/**
 * Enhanced Graph Node displaying BOTH Mastery Heatmap AND Exam Weight Importance directly on the node!
 */
export function ConceptNodeCard({ data }: NodeProps<ConceptFlowNode>) {
  const { concept, isHighlighted, isSelected } = data;
  const style = HEATMAP_STYLES[concept.heatmapColor];
  const masteryPct = Math.round(concept.masteryScore * 100);
  const examPct = Math.round(concept.examWeight * 100);

  return (
    <div
      className={`w-[255px] rounded-2xl border p-3.5 backdrop-blur-xl transition-all ${style.border} ${style.bg} ${
        isHighlighted ? "animate-pulse-ring ring-2 ring-[#e6c87a]" : ""
      } ${isSelected ? "scale-[1.03] shadow-2xl ring-2 ring-white/75" : "shadow-lg hover:border-white/30"} ${
        concept.isExamHotspot ? "shadow-[0_0_24px_rgba(251,146,60,0.18)]" : ""
      }`}
    >
      <Handle type="target" position={Position.Left} className="!h-2.5 !w-2.5 !bg-stone-400" />

      <div className="flex items-start justify-between gap-2">
        <span className="line-clamp-2 text-[13px] font-semibold leading-snug text-stone-100">
          {concept.label}
        </span>
        <span
          className={`flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
            concept.isExamHotspot
              ? "bg-orange-500/25 text-orange-200 ring-1 ring-orange-400/40"
              : "bg-white/10 text-stone-300"
          }`}
          title={`Mức độ trọng tâm trong đề thi: ${examPct}%`}
        >
          {concept.isExamHotspot && <Flame className="h-3 w-3 text-orange-300" />}
          Đề {examPct}%
        </span>
      </div>

      <div className="mt-1 truncate text-[10px] text-stone-400">{concept.chapter}</div>

      {/* Mastery Bar */}
      <div className="mt-2.5 space-y-1.5">
        <div>
          <div className="mb-1 flex items-center justify-between text-[10px]">
            <span className={`rounded-md px-1.5 py-0.5 font-medium ${style.badge}`}>{style.label}</span>
            <span className="font-mono font-bold text-stone-200">Hiểu {masteryPct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div className={`h-full rounded-full transition-all duration-500 ${style.bar}`} style={{ width: `${masteryPct}%` }} />
          </div>
        </div>

        {/* Exam Importance Micro-Bar directly visible in node */}
        <div className="flex items-center gap-2 pt-0.5 text-[9px] text-stone-400">
          <span className="shrink-0">Trọng tâm đề</span>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#e6c87a] to-orange-400"
              style={{ width: `${Math.min(100, examPct * 2.2)}%` }}
            />
          </div>
        </div>
      </div>

      <Handle type="source" position={Position.Right} className="!h-2.5 !w-2.5 !bg-stone-400" />
    </div>
  );
}
