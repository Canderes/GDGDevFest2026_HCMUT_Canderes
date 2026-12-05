"use client";

import React, { useState } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Crown,
  Flame,
  Lock,
  RotateCcw,
  Shield,
  Sparkles,
  Zap,
} from "lucide-react";
import { formatApiErrorMessage, studyApi } from "@/services/api-client";
import { STUDY_BADGES, StudyBadge } from "@/services/workspace-lessons";
import { useWorkspace } from "@/store/workspace-store";

const RATINGS: Array<{ value: 1 | 2 | 3 | 4; label: string; score: number; style: string; hint: string }> = [
  { value: 1, label: "Quên", score: 0.2, style: "border-rose-400/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25", hint: "Nhắc lại ngay" },
  { value: 2, label: "Khó", score: 0.55, style: "border-amber-400/30 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25", hint: "~2 ngày" },
  { value: 3, label: "Tốt", score: 0.85, style: "border-[#e6c87a]/35 bg-[#e6c87a]/15 text-[#f4dfa1] hover:bg-[#e6c87a]/25", hint: "~4 ngày" },
  { value: 4, label: "Thuộc lòng", score: 1.0, style: "border-emerald-400/30 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25", hint: "~7 ngày" },
];

function BadgeIcon({ icon }: { icon: StudyBadge["icon"] }) {
  if (icon === "flame") return <Flame className="h-5 w-5" />;
  if (icon === "zap") return <Zap className="h-5 w-5" />;
  if (icon === "crown") return <Crown className="h-5 w-5" />;
  if (icon === "shield") return <Shield className="h-5 w-5" />;
  return <Award className="h-5 w-5" />;
}

/**
 * TAB 5 — Ôn tập Chủ động Hàng ngày (Daily Active Recall Quest + Badges + Mock Exam toggle)
 */
export function FlashcardDeckView() {
  const {
    allFlashcards,
    streakDays,
    dailyRecallCompleted,
    dailyRecallGoal,
    updateNodeMastery,
    incrementDailyRecall,
    setActiveTab,
    showToast,
  } = useWorkspace();

  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [mentalDraft, setMentalDraft] = useState("");

  const card = allFlashcards[index % Math.max(1, allFlashcards.length)];
  const missionPct = Math.min(100, Math.round((dailyRecallCompleted / dailyRecallGoal) * 100));
  const missionDone = dailyRecallCompleted >= dailyRecallGoal;

  const handleRate = async (rating: 1 | 2 | 3 | 4, score: number) => {
    if (!card) return;
    try {
      const res = await studyApi.reviewFlashcard(card.id, rating);
      if (card.conceptNodeId) {
        updateNodeMastery(card.conceptNodeId, score, 0.25);
      }
      incrementDailyRecall();
      showToast(`Ghi nhận Active Recall (+${res.nextIntervalDays} ngày ôn lại)`);
      setFlipped(false);
      setMentalDraft("");
      setIndex((i) => (i + 1) % allFlashcards.length);
    } catch (err) {
      showToast(formatApiErrorMessage(err));
    }
  };

  return (
    <div className="mx-auto h-full max-w-[1280px] overflow-y-auto px-3 sm:px-6 pb-14 pt-2 md:pr-20">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-100">Nhiệm vụ Ôn tập Chủ động (Active Recall)</h1>
          <p className="mt-0.5 text-xs text-stone-400">
            Câu hỏi ngắn trọng tâm mỗi ngày để củng cố trí nhớ dài hạn &amp; mở khóa huy hiệu chuỗi học
          </p>
        </div>

        <button
          onClick={() => setActiveTab("exam-studio")}
          className="glass-pill glass-panel-hover flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-stone-200"
        >
          <ClipboardCheck className="h-4 w-4 text-[#e6c87a]" />
          <span>Sang Tab Set Đề Thi</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT (8 cols): Daily Quest Progress + Short Active Recall Card */}
        <div className="space-y-4 lg:col-span-8">
          {/* Daily Quest Progress Banner */}
          <div className="glass-panel rounded-3xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-orange-400/15 text-orange-300">
                  <Flame className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-stone-100">
                    {missionDone
                      ? "🎉 Hoàn thành Nhiệm vụ Active Recall hôm nay!"
                      : `Nhiệm vụ hôm nay: ${dailyRecallCompleted} / ${dailyRecallGoal} câu hỏi trọng tâm`}
                  </div>
                  <div className="text-[11px] text-stone-400">
                    Chuỗi hiện tại: <b className="text-orange-300">{streakDays} ngày liên tiếp</b>
                  </div>
                </div>
              </div>
              <span className="font-mono text-sm font-extrabold text-[#e6c87a]">{missionPct}%</span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-orange-400 via-[#e6c87a] to-emerald-400 transition-all duration-500"
                style={{ width: `${missionPct}%` }}
              />
            </div>
          </div>

          {/* Short Active Recall Card */}
          {card && (
            <div className="glass-panel rounded-3xl p-6">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e6c87a]/15 px-3 py-1 font-semibold text-[#f4dfa1]">
                  <Sparkles className="h-3.5 w-3.5" /> {card.conceptLabel}
                </span>
                <span className="font-mono text-[11px] text-stone-400">
                  Câu {(index % allFlashcards.length) + 1} / {allFlashcards.length}
                </span>
              </div>

              <div className="my-6 text-center">
                <p className="text-lg font-bold leading-relaxed text-stone-50">{card.front}</p>
              </div>

              {!flipped ? (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={mentalDraft}
                    onChange={(e) => setMentalDraft(e.target.value)}
                    placeholder="Gõ nhanh ý chính bạn nhớ trong đầu (Active Recall)..."
                    className="w-full rounded-2xl border border-white/10 bg-black/35 px-4 py-3 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[#e6c87a]/50 focus:outline-none"
                  />
                  <button
                    onClick={() => setFlipped(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#e6c87a] py-3 text-xs font-bold text-[#131912] transition hover:brightness-110"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Kiểm tra đáp án chuẩn</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-emerald-400/25 bg-emerald-950/25 p-4 text-sm leading-relaxed text-stone-100">
                    {card.back}
                    <div className="mt-2.5 flex items-center gap-1.5 font-mono text-[11px] text-stone-400">
                      <BookOpen className="h-3.5 w-3.5 text-[#e6c87a]" />
                      <span>{card.citation ?? "Tài liệu môn học"}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {RATINGS.map((r) => (
                      <button
                        key={r.value}
                        onClick={() => void handleRate(r.value, r.score)}
                        className={`rounded-2xl border p-3 text-center transition ${r.style}`}
                      >
                        <div className="text-xs font-bold">{r.label}</div>
                        <div className="mt-0.5 text-[10px] opacity-80">{r.hint}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT (4 cols): Streak Milestone Badges Showcase */}
        <div className="lg:col-span-4">
          <div className="glass-panel rounded-3xl p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-4.5 w-4.5 text-[#e6c87a]" />
                <h2 className="text-sm font-bold text-stone-100">Huy hiệu Chuỗi học</h2>
              </div>
              <span className="font-mono text-xs text-[#e6c87a]">
                {STUDY_BADGES.filter((b) => streakDays >= b.requirementDays).length}/{STUDY_BADGES.length}
              </span>
            </div>

            <div className="mt-4 space-y-2.5">
              {STUDY_BADGES.map((badge) => {
                const unlocked = streakDays >= badge.requirementDays;
                return (
                  <div
                    key={badge.id}
                    className={`flex items-center gap-3 rounded-2xl border p-3 transition ${
                      unlocked
                        ? "border-[#e6c87a]/40 bg-[#e6c87a]/10 shadow-sm"
                        : "border-white/10 bg-black/25 opacity-60"
                    }`}
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                        unlocked ? "bg-[#e6c87a] text-[#131912]" : "bg-white/5 text-stone-500"
                      }`}
                    >
                      {unlocked ? <BadgeIcon icon={badge.icon} /> : <Lock className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-bold text-stone-100">{badge.title}</span>
                        {unlocked && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                      </div>
                      <div className="text-[11px] text-stone-400">{badge.subtitle}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
