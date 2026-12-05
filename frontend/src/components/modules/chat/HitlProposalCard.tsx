"use client";

import React, { useState } from "react";
import { CalendarPlus, Check, Layers, Sparkles, X } from "lucide-react";
import { formatApiErrorMessage, studyApi } from "@/services/api-client";
import { useWorkspace } from "@/store/workspace-store";

export interface ProposalActionData {
  action: "PROPOSE_SCHEDULE" | "PROPOSE_FLASHCARDS";
  payload: Record<string, unknown>;
}

export function HitlProposalCard({ data }: { data: ProposalActionData }) {
  const { addScheduleItemsFromProposal, addFlashcardsFromProposal, setActiveTab, showToast } = useWorkspace();
  const [state, setState] = useState<"PENDING" | "SAVING" | "CONFIRMED" | "REJECTED">("PENDING");

  const proposalId = String(data.payload.proposalId ?? `prop-${Date.now()}`);

  const handleConfirm = async () => {
    if (state !== "PENDING") return;
    setState("SAVING");
    try {
      const res = await studyApi.confirmProposal(proposalId);
      if (res.ok && !res.alreadyCommitted) {
        if (data.action === "PROPOSE_SCHEDULE") {
          const sessions =
            (data.payload.sessions as Array<{
              title: string;
              scheduledDate: string;
              durationMinutes: number;
              conceptNodeIds: string[];
              conceptLabels: string[];
              priorityScore: number;
            }>) ?? [];
          const courseId = String(data.payload.courseId ?? "co2003");
          addScheduleItemsFromProposal(
            proposalId,
            sessions.map((s) => ({ ...s, courseId }))
          );
        } else if (data.action === "PROPOSE_FLASHCARDS") {
          const cards = (data.payload.cards as Array<{ front: string; back: string; citation?: string }>) ?? [];
          addFlashcardsFromProposal(
            String(data.payload.courseId ?? "co2003"),
            (data.payload.conceptNodeId as string) ?? null,
            String(data.payload.conceptLabel ?? "Chủ đề ôn tập"),
            cards
          );
        }
      }
      setState("CONFIRMED");
    } catch (err) {
      setState("PENDING");
      showToast(formatApiErrorMessage(err));
    }
  };

  const handleReject = async () => {
    if (state !== "PENDING") return;
    try {
      await studyApi.rejectProposal(proposalId);
      setState("REJECTED");
    } catch (err) {
      showToast(formatApiErrorMessage(err));
    }
  };

  const isSchedule = data.action === "PROPOSE_SCHEDULE";
  const sessions = isSchedule
    ? ((data.payload.sessions as Array<{ title: string; scheduledDate: string; durationMinutes: number }>) ?? [])
    : [];
  const cards = !isSchedule
    ? ((data.payload.cards as Array<{ front: string; back: string }>) ?? [])
    : [];

  return (
    <div className="my-2 overflow-hidden rounded-2xl border border-[#e6c87a]/30 bg-[#e6c87a]/[0.07]">
      <div className="flex items-center gap-2 border-b border-white/10 px-3.5 py-2.5 text-xs font-semibold text-[#f4dfa1]">
        {isSchedule ? <CalendarPlus className="h-4 w-4 text-[#e6c87a]" /> : <Layers className="h-4 w-4 text-[#e6c87a]" />}
        <span>{isSchedule ? "Đề xuất cập nhật Lịch học" : "Đề xuất bộ Thẻ ghi nhớ mới"}</span>
      </div>

      <div className="space-y-2 p-3 text-xs">
        {isSchedule && typeof data.payload.reason === "string" && (
          <p className="flex items-start gap-1.5 rounded-xl bg-black/25 p-2 text-[11px] text-stone-300">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#e6c87a]" />
            <span>{data.payload.reason}</span>
          </p>
        )}

        {isSchedule ? (
          <div className="space-y-1.5">
            {sessions.map((s, idx) => (
              <div key={idx} className="rounded-xl border border-white/10 bg-black/30 p-2.5">
                <div className="font-semibold text-stone-100">{s.title}</div>
                <div className="mt-1 text-[11px] text-stone-400">
                  Ngày {s.scheduledDate} • {s.durationMinutes} phút
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-1.5">
            {cards.map((c, idx) => (
              <div key={idx} className="rounded-xl border border-white/10 bg-black/30 p-2.5">
                <div className="font-semibold text-stone-100">{c.front}</div>
                <div className="mt-0.5 line-clamp-2 text-[11px] text-stone-400">{c.back}</div>
              </div>
            ))}
          </div>
        )}

        <div className="pt-1">
          {state === "PENDING" || state === "SAVING" ? (
            <div className="flex items-center gap-2">
              <button
                onClick={handleConfirm}
                disabled={state === "SAVING"}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#e6c87a] px-3 py-2 text-xs font-bold text-[#131912] transition hover:brightness-110 disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{state === "SAVING" ? "Đang lưu..." : "Áp dụng vào kế hoạch"}</span>
              </button>
              <button
                onClick={handleReject}
                disabled={state === "SAVING"}
                className="flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-stone-300 hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : state === "CONFIRMED" ? (
            <div className="flex items-center justify-between rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-200">
              <span className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-emerald-400" /> Đã áp dụng
              </span>
              <button
                onClick={() => setActiveTab(isSchedule ? "plans" : "daily-review")}
                className="underline hover:text-white"
              >
                Xem ngay →
              </button>
            </div>
          ) : (
            <div className="rounded-xl bg-white/5 px-3 py-2 text-xs text-stone-400">Đã bỏ qua đề xuất.</div>
          )}
        </div>
      </div>
    </div>
  );
}
