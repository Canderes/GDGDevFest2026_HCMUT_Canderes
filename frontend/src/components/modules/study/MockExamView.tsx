"use client";

import React, { useState } from "react";
import { CheckCircle2, ClipboardCheck, Flame, RotateCcw, XCircle } from "lucide-react";
import { useWorkspace } from "@/store/workspace-store";

export function MockExamView() {
  const { mockExam, updateNodeMastery, highlightNodes, showToast } = useWorkspace();
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);

  if (!mockExam) {
    return <div className="p-6 text-xs text-stone-400">Đang chuẩn bị đề luyện tập...</div>;
  }

  const total = mockExam.questions.length;
  const answeredCount = Object.keys(selectedAnswers).length;
  const correctCount = mockExam.questions.filter((q) => selectedAnswers[q.id] === q.correctIndex).length;
  const scorePct = Math.round((correctCount / Math.max(1, total)) * 100);

  const handleSubmit = () => {
    setSubmitted(true);
    const wrongNodeIds: string[] = [];
    for (const q of mockExam.questions) {
      const isRight = selectedAnswers[q.id] === q.correctIndex;
      updateNodeMastery(q.conceptNodeId, isRight ? 1.0 : 0.15, 0.4);
      if (!isRight) wrongNodeIds.push(q.conceptNodeId);
    }
    showToast(`Hoàn thành (${correctCount}/${total} câu đúng) • Bản đồ Tri thức đã được cập nhật!`);
    if (wrongNodeIds.length > 0) highlightNodes(wrongNodeIds, false);
  };

  const handleReset = () => {
    setSelectedAnswers({});
    setSubmitted(false);
  };

  return (
    <div className="mx-auto h-full max-w-4xl space-y-5 overflow-y-auto px-3 sm:px-5 pb-12 pt-3 md:pr-20">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-400/20 px-2.5 py-0.5 text-[11px] font-semibold text-orange-200">
              <Flame className="h-3.5 w-3.5" /> Trọng tâm ra thi
            </span>
            <span className="font-mono text-xs text-stone-400">{mockExam.durationMinutes} phút</span>
          </div>
          <h2 className="mt-1.5 text-base font-bold text-stone-100">{mockExam.title}</h2>
          <p className="mt-0.5 text-xs text-stone-400">
            Câu trả lời sai sẽ tự động được đánh dấu lại trên Bản đồ Tri thức để ưu tiên ôn tập
          </p>
        </div>

        {submitted ? (
          <div className="flex items-center gap-3">
            <div className="rounded-2xl border border-[#e6c87a]/40 bg-[#e6c87a]/15 px-4 py-2 text-center">
              <div className="text-[10px] uppercase tracking-wider text-[#f4dfa1]">Kết quả</div>
              <div className="font-mono text-lg font-extrabold text-stone-50">{scorePct}%</div>
            </div>
            <button
              onClick={handleReset}
              className="flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-stone-200 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Làm lại
            </button>
          </div>
        ) : (
          <button
            onClick={handleSubmit}
            disabled={answeredCount === 0}
            className="flex items-center gap-1.5 rounded-2xl bg-[#e6c87a] px-4 py-2.5 text-xs font-bold text-[#131912] shadow-lg transition hover:brightness-110 disabled:opacity-40"
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>
              Nộp bài ({answeredCount}/{total})
            </span>
          </button>
        )}
      </div>

      <div className="space-y-4">
        {mockExam.questions.map((q, idx) => {
          const picked = selectedAnswers[q.id];
          const isRight = picked === q.correctIndex;
          return (
            <div key={q.id} className="glass-panel rounded-3xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#e6c87a]">
                  Câu {idx + 1} • {q.conceptLabel}
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-medium text-stone-300">
                  Mức {q.difficulty}
                </span>
              </div>

              <p className="mt-2 text-sm font-semibold text-stone-100">{q.question}</p>

              <div className="mt-3 space-y-2">
                {q.options.map((opt, optIdx) => {
                  const chosen = picked === optIdx;
                  let cls = "border-white/10 bg-black/25 text-stone-300 hover:border-white/25 hover:bg-white/[0.06]";
                  if (!submitted && chosen) {
                    cls = "border-[#e6c87a] bg-[#e6c87a]/15 text-[#f7e7b8] font-semibold";
                  } else if (submitted) {
                    if (optIdx === q.correctIndex) {
                      cls = "border-emerald-400/60 bg-emerald-500/15 text-emerald-200 font-semibold";
                    } else if (chosen && optIdx !== q.correctIndex) {
                      cls = "border-rose-400/60 bg-rose-500/15 text-rose-200";
                    }
                  }

                  return (
                    <button
                      key={optIdx}
                      disabled={submitted}
                      onClick={() => setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                      className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left text-xs transition ${cls}`}
                    >
                      <span>
                        <b className="mr-2 font-mono">{String.fromCharCode(65 + optIdx)}.</b>
                        {opt}
                      </span>
                      {submitted && optIdx === q.correctIndex && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      )}
                      {submitted && chosen && optIdx !== q.correctIndex && (
                        <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                      )}
                    </button>
                  );
                })}
              </div>

              {submitted && (
                <div
                  className={`mt-3 rounded-2xl border p-3.5 text-xs ${
                    isRight
                      ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-100"
                      : "border-rose-400/25 bg-rose-500/10 text-rose-100"
                  }`}
                >
                  <div className="font-bold">
                    {isRight ? "Chính xác!" : "Cần ôn lại — Đã cập nhật độ ưu tiên cho chủ đề này"}
                  </div>
                  <p className="mt-1 leading-relaxed opacity-90">{q.explanation}</p>
                  <div className="mt-1.5 font-mono text-[10px] opacity-75">Nguồn: {q.citation}</div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
