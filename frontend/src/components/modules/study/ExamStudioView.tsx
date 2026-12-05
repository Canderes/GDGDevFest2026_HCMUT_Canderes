"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BookMarked,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  Flag,
  Flame,
  Info,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import { MockQuestion } from "@/contracts/api";
import { formatApiErrorMessage, isMockMode, studyApi } from "@/services/api-client";
import { INITIAL_MOCK_EXAMS } from "@/services/mock-data";
import { useWorkspace } from "@/store/workspace-store";
import { CourseSelectorDropdown } from "@/components/common/CourseSelectorDropdown";
import { ExamTrendPoint, buildExamTrendPoints } from "@/lib/live-helpers";

function ExamJournalTrendChart({ points }: { points: ExamTrendPoint[] }) {
  if (points.length === 0) return null;

  const width = 560;
  const height = 140;
  const padX = 34;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const coords = points.map((pt, idx) => {
    const x = points.length === 1 ? padX + innerW / 2 : padX + (idx / (points.length - 1)) * innerW;
    const y = padY + (1 - pt.score / 10) * innerH;
    return { ...pt, x, y };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const areaPoints = `${coords[0].x},${padY + innerH} ${polylinePoints} ${coords[coords.length - 1].x},${padY + innerH}`;
  const targetY = padY + (1 - 8 / 10) * innerH;

  return (
    <div className="mt-4 rounded-2xl border border-white/10 bg-black/30 p-3.5">
      <div className="mb-2 flex items-center justify-between text-[10px] text-stone-400">
        <span className="font-semibold text-stone-200">Biểu đồ tiến bộ điểm số (thang 10)</span>
        <span className="font-mono text-[#e6c87a]">Mục tiêu mốc 8.0/10</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-36 w-full overflow-visible">
        <defs>
          <linearGradient id="examTrendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e6c87a" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#e6c87a" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines: 0, 5, 8 (target), 10 */}
        {[0, 5, 10].map((v) => {
          const y = padY + (1 - v / 10) * innerH;
          return (
            <g key={v}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
              <text x={padX - 8} y={y + 3} textAnchor="end" fontSize="9" fill="#78716c" fontFamily="monospace">
                {v}
              </text>
            </g>
          );
        })}

        {/* Dashed 8.0 target line */}
        <line
          x1={padX}
          y1={targetY}
          x2={width - padX}
          y2={targetY}
          stroke="rgba(52,211,153,0.4)"
          strokeDasharray="4 4"
          strokeWidth="1"
        />

        {coords.length >= 2 && (
          <>
            <polygon points={areaPoints} fill="url(#examTrendFill)" />
            <polyline
              fill="none"
              stroke="#e6c87a"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePoints}
            />
          </>
        )}

        {coords.map((c) => {
          const dotColor = c.score >= 8 ? "#34d399" : c.score >= 5 ? "#e6c87a" : "#fb7185";
          return (
            <g key={c.id}>
              <circle cx={c.x} cy={c.y} r="4.5" fill={dotColor} stroke="#111711" strokeWidth="2" />
              <text
                x={c.x}
                y={Math.max(11, c.y - 9)}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#f4f6f2"
                fontFamily="monospace"
              >
                {c.score}
              </text>
              <text
                x={c.x}
                y={height - 3}
                textAnchor="middle"
                fontSize="9"
                fill="#a8a29e"
                fontFamily="monospace"
              >
                L{c.attemptIndex} ({c.shortDate})
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

type ExamPeriod = "midterm" | "final";
type ExamDifficulty = "basic" | "sample_match" | "hard" | "weak_focus";

interface ExamSetItem {
  id: string;
  courseId: string;
  period: ExamPeriod;
  title: string;
  difficulty: ExamDifficulty;
  questionCount: number;
  durationMinutes: number;
  basedOnSample: boolean;
  sampleSource: string;
  lastScore: number | null;
  questions: MockQuestion[];
}

const DIFFICULTY_META: Record<ExamDifficulty, { label: string; desc: string; badge: string }> = {
  basic: { label: "Cơ bản", desc: "Củng cố định nghĩa & nền tảng", badge: "bg-emerald-500/15 text-emerald-200" },
  sample_match: { label: "Chuẩn Đề Mẫu", desc: "Bám sát 100% cấu trúc đề trường", badge: "bg-[#e6c87a]/20 text-[#f4dfa1]" },
  hard: { label: "Nâng cao (9+)", desc: "Tăng câu vận dụng cao & bẫy", badge: "bg-rose-500/20 text-rose-200" },
  weak_focus: { label: "Đánh lỗ hổng", desc: "Xoáy sâu vào các node đỏ", badge: "bg-orange-500/20 text-orange-200" },
};

const INITIAL_EXAM_SETS: ExamSetItem[] = [
  {
    id: "set-co-mid-1",
    courseId: "co2003",
    period: "midterm",
    title: "Đề Giữa kỳ #01 — Bám đề mẫu 2023–2025 (BST, AVL, Red-Black)",
    difficulty: "sample_match",
    questionCount: 4,
    durationMinutes: 15,
    basedOnSample: true,
    sampleSource: "DeThi_GiuaKy_CO2003_2023_2025.pdf",
    lastScore: null,
    questions: INITIAL_MOCK_EXAMS.co2003.questions,
  },
  {
    id: "set-co-mid-2",
    courseId: "co2003",
    period: "midterm",
    title: "Đề Giữa kỳ #02 — Chuyên sâu Lỗ hổng Cây cân bằng & Hash",
    difficulty: "weak_focus",
    questionCount: 4,
    durationMinutes: 15,
    basedOnSample: true,
    sampleSource: "DeThi_GiuaKy_CO2003_2023_2025.pdf",
    lastScore: 75,
    questions: [...INITIAL_MOCK_EXAMS.co2003.questions].reverse(),
  },
  {
    id: "set-co-fin-1",
    courseId: "co2003",
    period: "final",
    title: "Đề Cuối kỳ #01 — Tổng hợp Cây cân bằng, Hash Table & Heap",
    difficulty: "hard",
    questionCount: 4,
    durationMinutes: 45,
    basedOnSample: true,
    sampleSource: "DeThi_GiuaKy_CO2003_2023_2025.pdf",
    lastScore: null,
    questions: INITIAL_MOCK_EXAMS.co2003.questions,
  },
  {
    id: "set-mt-mid-1",
    courseId: "mt1003",
    period: "midterm",
    title: "Đề Giữa kỳ #01 — Giới hạn, Đạo hàm & Khai triển Taylor",
    difficulty: "sample_match",
    questionCount: 1,
    durationMinutes: 20,
    basedOnSample: true,
    sampleSource: "NganHangDe_MT1003_CuoiKy.pdf",
    lastScore: null,
    questions: INITIAL_MOCK_EXAMS.mt1003.questions,
  },
  {
    id: "set-mt-fin-1",
    courseId: "mt1003",
    period: "final",
    title: "Đề Cuối kỳ #01 — Tích phân Suy rộng & Ứng dụng (Chuẩn đề trường)",
    difficulty: "sample_match",
    questionCount: 1,
    durationMinutes: 45,
    basedOnSample: true,
    sampleSource: "NganHangDe_MT1003_CuoiKy.pdf",
    lastScore: 80,
    questions: INITIAL_MOCK_EXAMS.mt1003.questions,
  },
];

/**
 * TAB 4 — Set Đề Thi (AI Exam Studio):
 * - Dùng CourseSelectorDropdown (mở rộng tốt 15+ môn).
 * - Khi chọn đề thi -> hiển thị Pop-up thông tin tổng quan đề thi trước khi bấm Bắt đầu làm bài.
 */
export function ExamStudioView() {
  const {
    courses,
    activeCourseId,
    setActiveCourseId,
    documents,
    journals,
    addJournalEntry,
    refreshJournals,
    updateNodeMastery,
    showToast,
  } = useWorkspace();

  // Auto-recorded Exam Journal status for the active exam attempt
  const [autoJournalSummary, setAutoJournalSummary] = useState<string | null>(null);

  const courseExamJournals = useMemo(
    () =>
      journals
        .filter((j) => j.entryType === "exam_reflection" && j.courseId === activeCourseId)
        .slice()
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [journals, activeCourseId]
  );

  const examTrendPoints = useMemo(() => buildExamTrendPoints(courseExamJournals), [courseExamJournals]);

  const examProgressStats = useMemo(() => {
    const scored = courseExamJournals
      .map((j) => j.scoreSnapshot)
      .filter((v): v is number => typeof v === "number");
    const latest = scored.length ? scored[scored.length - 1] : null;
    const prev = scored.length >= 2 ? scored[scored.length - 2] : null;
    const delta = latest !== null && prev !== null ? Number((latest - prev).toFixed(2)) : null;
    return { total: courseExamJournals.length, latest, prev, delta };
  }, [courseExamJournals]);

  const [examSets, setExamSets] = useState<ExamSetItem[]>(INITIAL_EXAM_SETS);
  const [periodTab, setPeriodTab] = useState<ExamPeriod>("midterm");

  useEffect(() => {
    if (isMockMode) return;
    let cancelled = false;
    void studyApi
      .getMockExams(activeCourseId)
      .then((liveExams) => {
        if (cancelled || liveExams.length === 0) return;
        const mapped: ExamSetItem[] = liveExams.map((ex) => ({
          id: ex.id,
          courseId: ex.courseId,
          period: ex.period ?? "midterm",
          title: ex.title,
          difficulty: ex.difficulty ?? "sample_match",
          questionCount: ex.questionCount ?? ex.questions.length,
          durationMinutes: ex.durationMinutes,
          basedOnSample: ex.basedOnSample ?? true,
          sampleSource: ex.sampleSource ?? "Đề mẫu môn học",
          lastScore: ex.score,
          questions: ex.questions,
        }));
        setExamSets((prev) => [
          ...mapped,
          ...prev.filter((p) => p.courseId !== activeCourseId),
        ]);
      })
      .catch(() => {
        // Keep current list if M2 mock-exams router is not mounted yet
      });
    return () => {
      cancelled = true;
    };
  }, [activeCourseId]);

  // AI Generator Settings
  const [genPeriod, setGenPeriod] = useState<ExamPeriod>("midterm");
  const [genDifficulty, setGenDifficulty] = useState<ExamDifficulty>("sample_match");
  const [genQuestionCount, setGenQuestionCount] = useState<number>(20);
  const [followSampleExam, setFollowSampleExam] = useState<boolean>(true);
  const [generating, setGenerating] = useState<boolean>(false);

  // Pre-Exam Briefing Pop-up + Active Exam Runner State
  const [previewExam, setPreviewExam] = useState<ExamSetItem | null>(null);
  const [runningExamId, setRunningExamId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flaggedIds, setFlaggedIds] = useState<Set<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const runningExam = useMemo(
    () => examSets.find((e) => e.id === runningExamId) ?? null,
    [examSets, runningExamId]
  );

  const countByCourse = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of courses) {
      map[c.id] = examSets.filter((e) => e.courseId === c.id).length;
    }
    return map;
  }, [courses, examSets]);

  useEffect(() => {
    if (!runningExam || submitted || secondsLeft <= 0) return;
    const id = setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [runningExam, submitted, secondsLeft]);

  const sampleDoc = documents.find((d) => d.docType === "exam");
  const filteredSets = examSets.filter((s) => s.courseId === activeCourseId && s.period === periodTab);

  const handleGenerateExam = async () => {
    setGenerating(true);
    try {
      const generated = await studyApi.generateMockExam(activeCourseId, {
        period: genPeriod,
        difficulty: genDifficulty,
        questionCount: genQuestionCount,
        followSampleExam,
      });
      const periodLabel = genPeriod === "midterm" ? "Giữa kỳ" : "Cuối kỳ";
      const diffLabel = DIFFICULTY_META[genDifficulty].label;
      const nextNum =
        examSets.filter((s) => s.courseId === activeCourseId && s.period === genPeriod).length + 1;

      const created: ExamSetItem = {
        id: generated.id,
        courseId: activeCourseId,
        period: generated.period ?? genPeriod,
        title: isMockMode
          ? `Đề ${periodLabel} #0${nextNum} (AI) — ${diffLabel} • ${genQuestionCount} câu`
          : generated.title,
        difficulty: generated.difficulty ?? genDifficulty,
        questionCount: generated.questionCount ?? genQuestionCount,
        durationMinutes: generated.durationMinutes,
        basedOnSample: generated.basedOnSample ?? followSampleExam,
        sampleSource: generated.sampleSource ?? sampleDoc?.filename ?? "Đề cương & Slide môn học",
        lastScore: generated.score,
        questions: generated.questions,
      };

      setExamSets((prev) => [created, ...prev]);
      setPeriodTab(genPeriod);
      setPreviewExam(created); // Immediately show Pre-Exam Info Pop-up!
      showToast(`AI đã sinh "${created.title}"!`);
    } catch (err) {
      showToast(formatApiErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const startExamConfirmed = (item: ExamSetItem) => {
    setPreviewExam(null);
    setRunningExamId(item.id);
    setAnswers({});
    setFlaggedIds(new Set());
    setSubmitted(false);
    setAutoJournalSummary(null);
    setSecondsLeft(item.durationMinutes * 60);
  };

  const toggleFlag = (qId: string) => {
    setFlaggedIds((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) next.delete(qId);
      else next.add(qId);
      return next;
    });
  };

  const jumpToQuestion = (idx: number) => {
    const el = document.getElementById(`exam-q-${idx}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const handleSubmitExam = async () => {
    if (!runningExam) return;
    setSubmitted(true);
    const total = runningExam.questions.length;
    const right = runningExam.questions.filter((q) => answers[q.id] === q.correctIndex).length;
    let pct = Math.round((right / Math.max(1, total)) * 100);

    try {
      const res = await studyApi.submitMockExam(runningExam.id, {
        answers,
        flaggedIds: Array.from(flaggedIds),
      });
      if (!isMockMode && typeof res.score === "number") {
        pct = Math.round(res.score);
      }
    } catch (err) {
      showToast(formatApiErrorMessage(err));
    }

    for (const q of runningExam.questions) {
      updateNodeMastery(q.conceptNodeId, answers[q.id] === q.correctIndex ? 1.0 : 0.2, 0.35);
    }

    setExamSets((prev) =>
      prev.map((e) => (e.id === runningExam.id ? { ...e, lastScore: pct } : e))
    );

    // Automatically record Exam Progress Journal (NO manual typing required!)
    const score10 = Number(((pct / 100) * 10).toFixed(1));
    const weakTopics = Array.from(
      new Set(
        runningExam.questions
          .filter((q) => answers[q.id] !== q.correctIndex)
          .map((q) => q.conceptLabel)
      )
    );
    const prevScore = examProgressStats.latest;
    const delta = prevScore !== null ? Number((score10 - prevScore).toFixed(1)) : null;
    const trendText =
      delta === null
        ? `Đạt ${score10}/10 (${right}/${total} câu đúng).`
        : delta > 0
          ? `Tiến bộ +${delta} điểm so với lần trước (đạt ${score10}/10, đúng ${right}/${total} câu).`
          : delta < 0
            ? `Giảm ${Math.abs(delta)} điểm so với lần trước (đạt ${score10}/10, đúng ${right}/${total} câu).`
            : `Giữ vững mức ${score10}/10 (${right}/${total} câu đúng).`;
    const focusText =
      weakTopics.length > 0
        ? `Chủ đề cần củng cố: ${weakTopics.join(", ")}.`
        : "Không phát hiện chủ đề sai nổi bật trong đề này.";
    const summaryLine = `${trendText} ${focusText}`;

    const inferredConfidence =
      score10 >= 9 ? 5 : score10 >= 7.5 ? 4 : score10 >= 6 ? 3 : score10 >= 4 ? 2 : 1;

    if (!isMockMode) {
      await refreshJournals();
    } else {
      await addJournalEntry({
        courseId: runningExam.courseId,
        mockExamId: runningExam.id,
        entryType: "exam_reflection",
        title: `Kết quả giải đề: ${runningExam.title.slice(0, 65)}`,
        contentMd: summaryLine,
        scoreSnapshot: score10,
        confidenceLevel: inferredConfidence,
        mistakeTags: weakTopics,
      });
    }
    setAutoJournalSummary(summaryLine);
    showToast(`Hoàn thành bài thi (${pct}%) • Đã tự động cập nhật Heatmap & Exam Journal!`);
  };

  // --- VIEW 2: ACTIVE EXAM RUNNER (Left: Questions | Right: Sticky Question Navigator) ---
  if (runningExam) {
    const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
    const secs = String(secondsLeft % 60).padStart(2, "0");
    const total = runningExam.questions.length;
    const answered = Object.keys(answers).length;
    const unanswered = total - answered;
    const right = runningExam.questions.filter((q) => answers[q.id] === q.correctIndex).length;

    return (
      <div className="mx-auto h-full max-w-[1380px] overflow-y-auto px-3 sm:px-6 pb-16 pt-2 md:pr-20">
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* LEFT (8 cols): Exam Header + Scrollable Questions */}
          <div className="space-y-4 lg:col-span-8">
            <div className="glass-panel rounded-3xl p-5">
              <button
                onClick={() => setRunningExamId(null)}
                className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-stone-400 hover:text-[#e6c87a]"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Quay lại danh sách Set Đề Thi
              </button>
              <h2 className="text-base font-bold text-stone-100">{runningExam.title}</h2>
              <p className="mt-0.5 text-[11px] text-stone-400">
                Nguồn chuẩn: {runningExam.sampleSource} • Cấu hình đề: {runningExam.questionCount} câu
              </p>
            </div>

            {runningExam.questions.map((q, idx) => {
              const picked = answers[q.id];
              const isFlagged = flaggedIds.has(q.id);
              return (
                <div key={q.id} id={`exam-q-${idx}`} className="glass-panel scroll-mt-6 rounded-3xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#e6c87a]">
                      Câu {idx + 1} • {q.conceptLabel}
                    </span>
                    <div className="flex items-center gap-2">
                      {!submitted && (
                        <button
                          type="button"
                          onClick={() => toggleFlag(q.id)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition ${
                            isFlagged
                              ? "border-orange-400/60 bg-orange-500/20 text-orange-200"
                              : "border-white/10 bg-white/5 text-stone-400 hover:text-stone-200"
                          }`}
                        >
                          <Flag className="h-3 w-3" />
                          <span>{isFlagged ? "Đã gắn cờ" : "Xem lại"}</span>
                        </button>
                      )}
                      <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] text-stone-300">
                        {q.difficulty}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-stone-100">{q.question}</p>
                  <div className="mt-3 space-y-2">
                    {q.options.map((opt, optIdx) => {
                      const chosen = picked === optIdx;
                      let cls = "border-white/10 bg-black/25 text-stone-300 hover:border-white/25";
                      if (!submitted && chosen) cls = "border-[#e6c87a] bg-[#e6c87a]/15 text-[#f4dfa1] font-semibold";
                      if (submitted) {
                        if (optIdx === q.correctIndex)
                          cls = "border-emerald-400/60 bg-emerald-500/15 text-emerald-200 font-semibold";
                        else if (chosen) cls = "border-rose-400/60 bg-rose-500/15 text-rose-200";
                      }
                      return (
                        <button
                          key={optIdx}
                          disabled={submitted}
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                          className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left text-xs transition ${cls}`}
                        >
                          <span>
                            <b className="mr-2 font-mono">{String.fromCharCode(65 + optIdx)}.</b>
                            {opt}
                          </span>
                          {submitted && optIdx === q.correctIndex && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                          {submitted && chosen && optIdx !== q.correctIndex && <XCircle className="h-4 w-4 text-rose-400" />}
                        </button>
                      );
                    })}
                  </div>
                  {submitted && (
                    <p className="mt-3 rounded-2xl bg-black/30 p-3 text-xs text-stone-300">
                      <b className="text-[#e6c87a]">Giải thích:</b> {q.explanation} ({q.citation})
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* RIGHT (4 cols): Sticky Question Status Palette & Timer */}
          <aside className="lg:sticky lg:top-3 lg:col-span-4">
            <div className="glass-panel space-y-4 rounded-3xl p-5 shadow-2xl">
              {/* Timer + Summary */}
              <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                    Thời gian còn lại
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 font-mono text-2xl font-extrabold text-[#e6c87a]">
                    <Clock className="h-5 w-5" />
                    <span>
                      {mins}:{secs}
                    </span>
                  </div>
                </div>
                {submitted ? (
                  <div className="rounded-2xl bg-emerald-500/20 px-3.5 py-2 text-center">
                    <div className="text-[10px] text-emerald-200">Điểm số</div>
                    <div className="font-mono text-base font-extrabold text-emerald-300">
                      {Math.round((right / Math.max(1, total)) * 100)}%
                    </div>
                  </div>
                ) : (
                  <div className="text-right text-xs">
                    <div className="font-mono font-bold text-stone-100">
                      {answered}/{total}
                    </div>
                    <div className="text-[10px] text-stone-400">đã làm</div>
                  </div>
                )}
              </div>

              {/* Progress Bar */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-stone-400">
                  <span>Tiến độ bài làm</span>
                  <span>{unanswered > 0 ? `Còn ${unanswered} câu chưa làm` : "Đã điền đủ các câu"}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#e6c87a] to-emerald-400 transition-all duration-300"
                    style={{ width: `${Math.round((answered / Math.max(1, total)) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Numbered Question Grid (Click to jump smoothly) */}
              <div>
                <div className="mb-2 text-xs font-semibold text-stone-200">Danh sách câu hỏi (bấm để nhảy tới)</div>
                <div className="grid max-h-[260px] grid-cols-5 gap-2 overflow-y-auto pr-1">
                  {runningExam.questions.map((q, idx) => {
                    const isAnswered = answers[q.id] !== undefined;
                    const isFlagged = flaggedIds.has(q.id);
                    const isCorrect = answers[q.id] === q.correctIndex;

                    let cellCls = "border-white/10 bg-white/[0.04] text-stone-400 hover:border-white/30 hover:text-stone-100";
                    if (!submitted) {
                      if (isFlagged) {
                        cellCls = "border-orange-400/70 bg-orange-500/20 text-orange-200 font-bold";
                      } else if (isAnswered) {
                        cellCls = "border-[#e6c87a]/70 bg-[#e6c87a]/25 text-[#f4dfa1] font-bold";
                      }
                    } else {
                      cellCls = isCorrect
                        ? "border-emerald-400/70 bg-emerald-500/20 text-emerald-200 font-bold"
                        : "border-rose-400/70 bg-rose-500/20 text-rose-200 font-bold";
                    }

                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => jumpToQuestion(idx)}
                        className={`relative flex h-10 items-center justify-center rounded-xl border font-mono text-xs transition ${cellCls}`}
                      >
                        {idx + 1}
                        {isFlagged && !submitted && (
                          <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-orange-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-3 text-[10px] text-stone-400">
                {!submitted ? (
                  <>
                    <span className="flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded border border-[#e6c87a]/70 bg-[#e6c87a]/30" /> Đã làm ({answered})
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded border border-white/15 bg-white/5" /> Chưa làm ({unanswered})
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded border border-orange-400/70 bg-orange-500/25" /> Gắn cờ ({flaggedIds.size})
                    </span>
                  </>
                ) : (
                  <>
                    <span className="flex items-center gap-1 text-emerald-300">
                      <span className="h-2.5 w-2.5 rounded bg-emerald-400" /> Đúng ({right})
                    </span>
                    <span className="flex items-center gap-1 text-rose-300">
                      <span className="h-2.5 w-2.5 rounded bg-rose-400" /> Sai ({total - right})
                    </span>
                  </>
                )}
              </div>

              {/* Submit / Return CTA */}
              {!submitted ? (
                <button
                  onClick={handleSubmitExam}
                  disabled={answered === 0}
                  className="w-full rounded-2xl bg-[#e6c87a] py-3 text-xs font-bold text-[#131912] shadow-lg transition hover:brightness-110 disabled:opacity-40"
                >
                  Nộp bài ngay ({answered}/{total} câu)
                </button>
              ) : (
                <div className="space-y-3">
                  {/* Automatic Exam Journal Confirmation Card (No manual form!) */}
                  <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-200">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Đã tự động lưu vào Exam Journal</span>
                    </div>
                    {autoJournalSummary && (
                      <p className="mt-1.5 text-[11px] leading-relaxed text-emerald-100/90">
                        {autoJournalSummary}
                      </p>
                    )}
                  </div>

                  <button
                    onClick={() => {
                      setRunningExamId(null);
                      setAutoJournalSummary(null);
                    }}
                    className="w-full rounded-2xl border border-white/15 bg-white/10 py-3 text-xs font-bold text-stone-100 hover:bg-white/15"
                  >
                    Quay lại danh sách Đề thi
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // --- VIEW 1: SET ĐỀ THI STUDIO ---
  return (
    <div className="mx-auto h-full max-w-[1380px] overflow-y-auto px-3 sm:px-6 pb-16 pt-2 md:pr-20">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-100">Set Đề Thi Thông Minh (AI Exam Studio)</h1>
          <p className="mt-0.5 text-xs text-stone-400">
            AI tự sinh đề thi bám sát đề mẫu từng môn, chia rõ Giữa kỳ &amp; Cuối kỳ với dung lượng và độ khó tùy chỉnh
          </p>
        </div>

        {/* Scalable Searchable Course Combobox (handles 15+ subjects cleanly!) */}
        <CourseSelectorDropdown
          courses={courses}
          value={activeCourseId}
          onChange={setActiveCourseId}
          countByCourse={countByCourse}
          align="right"
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT (5 cols): AI Exam Generator Settings */}
        <div className="lg:col-span-5">
          <div className="glass-panel space-y-4 rounded-3xl p-5">
            <div className="flex items-center gap-2 border-b border-white/10 pb-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#e6c87a]/15 text-[#e6c87a]">
                <SlidersHorizontal className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-stone-100">Cài đặt Sinh Đề AI</h2>
                <p className="text-[11px] text-stone-400">Tùy biến cấu trúc đề theo mục tiêu ôn thi</p>
              </div>
            </div>

            <label className="flex cursor-pointer items-start justify-between gap-3 rounded-2xl border border-[#e6c87a]/30 bg-[#e6c87a]/10 p-3.5">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#f4dfa1]">
                  <FileCheck2 className="h-3.5 w-3.5" />
                  <span>Bám sát Đề mẫu đã gửi (Mặc định)</span>
                </div>
                <p className="mt-1 text-[11px] text-stone-300">
                  Chuẩn tham chiếu:{" "}
                  <span className="font-mono text-stone-100">{sampleDoc?.filename ?? "Đề mẫu của môn học"}</span>
                </p>
              </div>
              <input
                type="checkbox"
                checked={followSampleExam}
                onChange={(e) => setFollowSampleExam(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#e6c87a]"
              />
            </label>

            <div>
              <div className="mb-2 text-xs font-semibold text-stone-300">Loại kỳ thi</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setGenPeriod("midterm")}
                  className={`rounded-2xl border py-2.5 text-xs font-bold transition ${
                    genPeriod === "midterm"
                      ? "border-[#e6c87a] bg-[#e6c87a]/15 text-[#f4dfa1]"
                      : "border-white/10 bg-black/25 text-stone-400 hover:text-stone-200"
                  }`}
                >
                  Đề Giữa kỳ (Midterm)
                </button>
                <button
                  onClick={() => setGenPeriod("final")}
                  className={`rounded-2xl border py-2.5 text-xs font-bold transition ${
                    genPeriod === "final"
                      ? "border-[#e6c87a] bg-[#e6c87a]/15 text-[#f4dfa1]"
                      : "border-white/10 bg-black/25 text-stone-400 hover:text-stone-200"
                  }`}
                >
                  Đề Cuối kỳ (Final)
                </button>
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-300">Dung lượng đề</span>
                <span className="font-mono font-bold text-[#e6c87a]">
                  {genQuestionCount} câu • ~{Math.max(10, Math.round(genQuestionCount * 1.5))} phút
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={50}
                step={5}
                value={genQuestionCount}
                onChange={(e) => setGenQuestionCount(Number(e.target.value))}
                className="w-full accent-[#e6c87a]"
              />
              <div className="mt-1 flex justify-between font-mono text-[10px] text-stone-500">
                <span>10 câu (Nhanh)</span>
                <span>25 câu (Giữa kỳ)</span>
                <span>50 câu (Full)</span>
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold text-stone-300">Độ khó &amp; Trọng tâm</div>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(DIFFICULTY_META) as ExamDifficulty[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => setGenDifficulty(d)}
                    className={`rounded-2xl border p-2.5 text-left transition ${
                      genDifficulty === d
                        ? "border-[#e6c87a] bg-[#e6c87a]/15"
                        : "border-white/10 bg-black/25 hover:border-white/25"
                    }`}
                  >
                    <div className="text-xs font-bold text-stone-100">{DIFFICULTY_META[d].label}</div>
                    <div className="mt-0.5 text-[10px] text-stone-400">{DIFFICULTY_META[d].desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handleGenerateExam}
              disabled={generating}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#e6c87a] py-3 text-xs font-bold text-[#131912] shadow-lg transition hover:brightness-110 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              <span>{generating ? "AI đang biên soạn đề từ đề mẫu..." : "Sinh Set Đề Thi mới bằng AI"}</span>
            </button>
          </div>
        </div>

        {/* RIGHT (7 cols): Categorized Exam Sets */}
        <div className="max-md:contents lg:col-span-7">
          <div className="glass-panel rounded-3xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPeriodTab("midterm")}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    periodTab === "midterm"
                      ? "bg-[#e6c87a] text-[#131912]"
                      : "border border-white/10 bg-white/5 text-stone-300 hover:bg-white/10"
                  }`}
                >
                  Đề Giữa kỳ ({examSets.filter((s) => s.courseId === activeCourseId && s.period === "midterm").length})
                </button>
                <button
                  onClick={() => setPeriodTab("final")}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    periodTab === "final"
                      ? "bg-[#e6c87a] text-[#131912]"
                      : "border border-white/10 bg-white/5 text-stone-300 hover:bg-white/10"
                  }`}
                >
                  Đề Cuối kỳ ({examSets.filter((s) => s.courseId === activeCourseId && s.period === "final").length})
                </button>
              </div>
              <span className="text-[11px] text-stone-400">Bấm đề để xem chi tiết trước khi làm</span>
            </div>

            <div className="mt-4 space-y-3">
              {filteredSets.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setPreviewExam(item)}
                  className="cursor-pointer rounded-2xl border border-white/10 bg-black/25 p-4 transition hover:border-[#e6c87a]/45 hover:bg-white/[0.05]"
                >
                  <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-start md:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${DIFFICULTY_META[item.difficulty].badge}`}>
                          {DIFFICULTY_META[item.difficulty].label}
                        </span>
                        {item.basedOnSample && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-stone-300">
                            <Flame className="h-3 w-3 text-orange-300" /> Bám đề mẫu
                          </span>
                        )}
                      </div>

                      <h3 className="mt-2 text-sm font-bold text-stone-100">{item.title}</h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-stone-400">
                        <span className="flex items-center gap-1">
                          <ClipboardCheck className="h-3.5 w-3.5 text-[#e6c87a]" /> {item.questionCount} câu hỏi
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" /> {item.durationMinutes} phút
                        </span>
                        <span className="truncate font-mono text-[10px] text-stone-500">
                          Chuẩn: {item.sampleSource}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-row-reverse items-center justify-between gap-2 md:flex-col md:items-end">
                      {item.lastScore !== null && (
                        <span className="rounded-xl bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-bold text-emerald-300">
                          Gần nhất: {item.lastScore}%
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewExam(item);
                        }}
                        className="flex items-center gap-1.5 rounded-xl bg-[#e6c87a]/20 px-4 py-2 text-xs font-bold text-[#f4dfa1] transition hover:bg-[#e6c87a] hover:text-[#131912]"
                      >
                        <Info className="h-3.5 w-3.5" />
                        <span>Xem thông tin &amp; Thi</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* EXAM PROGRESS & REFLECTION JOURNAL (Tracks score trend & improvement per subject) */}
          <div className="glass-panel mt-5 rounded-3xl p-5 max-md:order-first max-md:mt-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                  <TrendingUp className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-stone-100">Exam Journal — Tiến độ &amp; Sự tiến bộ</h2>
                  <p className="text-[11px] text-stone-400">
                    Tự động tổng hợp điểm số, độ tiến bộ và lỗ hổng sau mỗi lần nộp đề
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 font-mono text-xs">
                <span className="rounded-xl bg-white/5 px-2.5 py-1 text-stone-200">
                  {examProgressStats.total} lần giải
                </span>
                {examProgressStats.latest !== null && (
                  <span className="rounded-xl bg-[#e6c87a]/15 px-2.5 py-1 font-bold text-[#f4dfa1]">
                    Gần nhất: {examProgressStats.latest}/10
                  </span>
                )}
                {examProgressStats.delta !== null && (
                  <span
                    className={`rounded-xl px-2.5 py-1 font-bold ${
                      examProgressStats.delta >= 0
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-rose-500/20 text-rose-300"
                    }`}
                  >
                    {examProgressStats.delta >= 0 ? `+${examProgressStats.delta}` : examProgressStats.delta} điểm
                  </span>
                )}
              </div>
            </div>

            {courseExamJournals.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-white/10 p-5 text-center text-xs text-stone-400">
                Chưa có nhật ký giải đề cho môn này. Hoàn thành 1 đề ở trên — hệ thống sẽ tự động ghi nhận điểm số và lỗ hổng!
              </div>
            ) : (
              <>
                <ExamJournalTrendChart points={examTrendPoints} />
                <div className="mt-4 space-y-2.5">
                  {courseExamJournals
                    .slice()
                    .reverse()
                    .map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-2xl border border-white/10 bg-black/25 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <BookMarked className="h-3.5 w-3.5 text-[#e6c87a]" />
                            <span className="text-xs font-bold text-stone-100">{entry.title}</span>
                          </div>
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          {typeof entry.scoreSnapshot === "number" && (
                            <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-300">
                              {entry.scoreSnapshot}/10
                            </span>
                          )}
                          {typeof entry.confidenceLevel === "number" && (
                            <span className="rounded-lg bg-white/10 px-2 py-0.5 text-stone-300">
                              Tự tin {entry.confidenceLevel}/5
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-stone-300">{entry.contentMd}</p>
                      {entry.mistakeTags.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {entry.mistakeTags.map((t, i) => (
                            <span
                              key={i}
                              className="rounded-md bg-rose-500/15 px-2 py-0.5 text-[10px] font-medium text-rose-200"
                            >
                              Lưu ý: {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* PRE-EXAM INFORMATION POP-UP MODAL (Shown before starting any exam!) */}
      {previewExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060a07]/85 p-4 backdrop-blur-xl">
          <div className="glass-panel w-full max-w-lg overflow-hidden rounded-[28px] border-[#e6c87a]/40 shadow-2xl">
            <div className="flex items-start justify-between border-b border-white/10 px-6 py-4">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-bold text-[#e6c87a]">
                  <span>{previewExam.period === "midterm" ? "ĐỀ THI GIỮA KỲ" : "ĐỀ THI CUỐI KỲ"}</span>
                  <span>•</span>
                  <span>{courses.find((c) => c.id === previewExam.courseId)?.code ?? previewExam.courseId.toUpperCase()}</span>
                </div>
                <h3 className="mt-1 text-base font-bold text-stone-50">{previewExam.title}</h3>
              </div>
              <button
                onClick={() => setPreviewExam(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-stone-300 hover:bg-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6 text-xs">
              {/* Key Exam Stats */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl border border-white/10 bg-black/30 p-3 text-center">
                  <div className="text-[10px] text-stone-400">Dung lượng</div>
                  <div className="mt-0.5 font-mono text-base font-bold text-stone-100">
                    {previewExam.questionCount} câu
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/30 p-3 text-center">
                  <div className="text-[10px] text-stone-400">Thời gian</div>
                  <div className="mt-0.5 font-mono text-base font-bold text-[#e6c87a]">
                    {previewExam.durationMinutes} phút
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/30 p-3 text-center">
                  <div className="text-[10px] text-stone-400">Độ khó</div>
                  <div className="mt-1 text-xs font-bold text-orange-200">
                    {DIFFICULTY_META[previewExam.difficulty].label}
                  </div>
                </div>
              </div>

              {/* Topics & Reference Sample */}
              <div className="space-y-2 rounded-2xl border border-white/10 bg-black/25 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-stone-200">Nguồn bám sát đề mẫu</span>
                  <span className="font-mono text-[10px] text-[#e6c87a]">{previewExam.sampleSource}</span>
                </div>
                <div className="pt-1">
                  <div className="mb-1.5 text-[11px] text-stone-400">Chủ đề được kiểm tra trong đề này:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from(new Set(previewExam.questions.map((q) => q.conceptLabel))).map((lbl, i) => (
                      <span key={i} className="rounded-lg bg-white/10 px-2 py-0.5 text-[11px] font-medium text-stone-200">
                        {lbl}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Exam Room Notice */}
              <div className="flex items-start gap-2 rounded-2xl border border-emerald-400/25 bg-emerald-950/25 p-3 text-[11px] text-emerald-100">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  Đồng hồ đếm ngược sẽ bắt đầu ngay khi bạn xác nhận. Sau khi nộp bài, điểm số từng phần sẽ tự động cập nhật lên màu Heatmap của Bản đồ Tri thức.
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-white/10 bg-black/35 px-6 py-4">
              <button
                onClick={() => setPreviewExam(null)}
                className="rounded-2xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-stone-300 hover:bg-white/10"
              >
                Để sau
              </button>
              <button
                onClick={() => startExamConfirmed(previewExam)}
                className="flex items-center gap-2 rounded-2xl bg-[#e6c87a] px-6 py-2.5 text-xs font-bold text-[#131912] shadow-lg transition hover:brightness-110"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Bắt đầu làm bài ngay</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
