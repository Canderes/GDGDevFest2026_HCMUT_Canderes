"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  Flame,
  GraduationCap,
  Lightbulb,
  Loader2,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Timer,
  X,
  XCircle,
} from "lucide-react";
import { formatApiErrorMessage, studyApi } from "@/services/api-client";
import { TASK_LESSONS } from "@/services/workspace-lessons";
import { useWorkspace } from "@/store/workspace-store";
import { SelfHealingMermaid } from "@/components/modules/chat/SelfHealingMermaid";
import { CourseSelectorDropdown } from "@/components/common/CourseSelectorDropdown";

interface InlineMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
}

/**
 * TAB 3 — Workspace Học tập Tập trung:
 * - Tích hợp trọn vẹn cả 3 góc nhìn (Lý thuyết cốt lõi + Trực quan & Ví dụ + Thực chiến Đề thi) trong 1 bài giảng liền mạch.
 * - Khi sinh viên xác nhận đã học xong -> mở Pop-up Quiz 4 câu che kín nền lý thuyết (closed-book) để kiểm tra độ hiểu thực sự.
 */
export function StudyWorkspaceView() {
  const {
    courses,
    allSchedules,
    activeWorkspaceTaskId,
    openTaskInWorkspace,
    closeWorkspaceTask,
    markScheduleDone,
    updateNodeMastery,
    addFocusMinutes,
    showToast,
    setActiveTab,
  } = useWorkspace();

  const [courseFilter, setCourseFilter] = useState<string>("ALL");
  // Mobile only: lesson AI chat collapses into a floating icon button
  const [mobileLessonChatOpen, setMobileLessonChatOpen] = useState(false);
  const [customGoal, setCustomGoal] = useState("");

  const activeTask = useMemo(
    () => allSchedules.find((s) => s.id === activeWorkspaceTaskId) ?? null,
    [allSchedules, activeWorkspaceTaskId]
  );

  const concepts = useMemo(() => {
    if (!activeTask) return [];
    return TASK_LESSONS[activeTask.courseId] ?? TASK_LESSONS.co2003;
  }, [activeTask]);

  const [conceptIdx, setConceptIdx] = useState(0);
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // Compact Pomodoro State (Top-Left)
  const [pomoMode, setPomoMode] = useState<"focus" | "break">("focus");
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);

  // Embedded Lesson AI Chat State (Bottom-Left)
  const [chatMsgs, setChatMsgs] = useState<InlineMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatStreaming, setChatStreaming] = useState(false);
  const lessonTopRef = useRef<HTMLDivElement>(null);

  const currentConcept = concepts[conceptIdx] ?? concepts[0];

  useEffect(() => {
    setAnswers({});
    setQuizSubmitted(false);
    setQuizModalOpen(false);
    lessonTopRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [conceptIdx, activeWorkspaceTaskId]);

  useEffect(() => {
    setConceptIdx(0);
    if (activeTask && concepts[0]) {
      setChatMsgs([
        {
          id: "w-init",
          role: "assistant",
          text: `Mình đang đồng hành cùng bạn ở "${concepts[0].title}". Có công thức hay bước giải nào chưa rõ cứ hỏi ngay tại đây nhé!`,
        },
      ]);
    }
  }, [activeWorkspaceTaskId, activeTask, concepts]);

  useEffect(() => {
    if (!pomoRunning) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setPomoRunning(false);
          if (pomoMode === "focus") addFocusMinutes(25);
          return pomoMode === "focus" ? 5 * 60 : 25 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [pomoRunning, pomoMode, addFocusMinutes]);

  const handleSendLessonQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || chatStreaming || !activeTask || !currentConcept) return;
    const uId = `u-${Date.now()}`;
    const aId = `a-${Date.now() + 1}`;
    setChatMsgs((prev) => [
      ...prev,
      { id: uId, role: "user", text: trimmed },
      { id: aId, role: "assistant", text: "" },
    ]);
    setChatInput("");
    setChatStreaming(true);

    try {
      await studyApi.streamAgentChat(
        activeTask.courseId,
        `[Ngữ cảnh bài giảng: ${currentConcept.title}] ${trimmed}`,
        [currentConcept.conceptNodeId],
        (ev) => {
          if (ev.type === "text_delta") {
            setChatMsgs((prev) =>
              prev.map((m) => (m.id === aId ? { ...m, text: m.text + ev.delta } : m))
            );
          } else if (ev.type === "error") {
            setChatMsgs((prev) =>
              prev.map((m) => (m.id === aId ? { ...m, text: m.text || ev.message } : m))
            );
          }
        },
        { channel: "lesson" }
      );
    } catch (err) {
      const friendly = formatApiErrorMessage(err);
      setChatMsgs((prev) =>
        prev.map((m) => (m.id === aId && !m.text ? { ...m, text: friendly } : m))
      );
    } finally {
      setChatStreaming(false);
    }
  };

  // --- VIEW 1: TASK PICKER ---
  if (!activeTask || !currentConcept) {
    const tasksToShow =
      courseFilter === "ALL" ? allSchedules : allSchedules.filter((s) => s.courseId === courseFilter);

    return (
      <div className="mx-auto flex h-full max-w-4xl flex-col overflow-y-auto px-3 sm:px-6 pb-16 pt-8 md:pr-20">
        <div className="text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#e6c87a]/30 bg-[#e6c87a]/10 px-3.5 py-1 text-xs font-semibold text-[#f4dfa1]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Workspace Tập trung</span>
          </div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-50 sm:text-4xl">
            Hôm nay bạn muốn hoàn thành điều gì?
          </h1>
          <p className="mt-2 text-xs text-stone-400">
            Chọn một nhiệm vụ bên dưới để mở không gian học sâu với Pomodoro, Trợ lý AI, Bài giảng tổng hợp &amp; Pop-up Quiz kiểm tra
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const firstPending = allSchedules.find((s) => s.status !== "DONE") ?? allSchedules[0];
            if (firstPending) {
              openTaskInWorkspace(firstPending.id, firstPending.courseId);
              if (customGoal.trim()) showToast(`Đã mở phiên tập trung: "${customGoal.trim()}"`);
              setCustomGoal("");
            }
          }}
          className="glass-panel mt-6 flex items-center gap-2 rounded-2xl p-2"
        >
          <input
            type="text"
            value={customGoal}
            onChange={(e) => setCustomGoal(e.target.value)}
            placeholder="Hoặc gõ chủ đề bạn muốn học ngay (VD: Ôn nhanh 4 phép xoay cây AVL)..."
            className="flex-1 bg-transparent px-3 py-2 text-xs text-stone-100 placeholder:text-stone-400 focus:outline-none"
          />
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-xl bg-[#e6c87a] px-4 py-2 text-xs font-bold text-[#131912] hover:brightness-110"
          >
            <span>Bắt đầu học</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-stone-400">
            Chọn nhiệm vụ cần học ({tasksToShow.length})
          </span>
          <CourseSelectorDropdown
            courses={courses}
            value={courseFilter}
            onChange={setCourseFilter}
            allowAll
            allLabel="Tất cả các môn"
            totalCount={allSchedules.length}
            align="right"
          />
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {tasksToShow.map((task) => {
            const course = courses.find((c) => c.id === task.courseId);
            const lessonCount = (TASK_LESSONS[task.courseId] ?? TASK_LESSONS.co2003).length;
            const isDone = task.status === "DONE";
            return (
              <button
                key={task.id}
                onClick={() => openTaskInWorkspace(task.id, task.courseId)}
                className="glass-panel glass-panel-hover group flex flex-col justify-between rounded-3xl p-5 text-left"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-[#e6c87a]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#f4dfa1]">
                      {course?.code ?? task.courseId.toUpperCase()}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-stone-400">
                      <Clock className="h-3 w-3" /> {task.durationMinutes}p • {lessonCount} concept
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-sm font-bold leading-snug text-stone-100 group-hover:text-[#f4dfa1]">
                    {task.title}
                  </h3>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
                  <span className={isDone ? "text-emerald-300" : "text-stone-400"}>
                    {isDone ? "✓ Đã hoàn thành" : `Lịch: ${task.scheduledDate}`}
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-[#e6c87a]">
                    Mở Workspace <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // --- VIEW 2: ACTIVE FOCUSED STUDY WORKSPACE ---
  // Integrate ALL 3 dimensions seamlessly into ONE cohesive AI-generated lesson
  const formalPart = currentConcept.contentByStyle.formal_theory;
  const visualPart = currentConcept.contentByStyle.visual_examples;
  const examPart = currentConcept.contentByStyle.practice_first;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  const answeredCount = Object.keys(answers).length;
  const totalQuestions = currentConcept.quiz.length;
  const correctCount = currentConcept.quiz.filter((q) => answers[q.id] === q.correctIndex).length;
  const isLastConcept = conceptIdx >= concepts.length - 1;

  const handleGradeConceptQuiz = () => {
    setQuizSubmitted(true);
    const ratio = correctCount / Math.max(1, totalQuestions);
    updateNodeMastery(currentConcept.conceptNodeId, ratio, 0.35);
    showToast(`Kết quả kiểm tra Concept: ${correctCount}/${totalQuestions} câu đúng • Đã cập nhật Bản đồ Tri thức!`);
  };

  const handleNextConcept = () => {
    setQuizModalOpen(false);
    if (!isLastConcept) {
      setConceptIdx((i) => i + 1);
    } else {
      markScheduleDone(activeTask.id);
      showToast(`🎉 Đã hoàn thành toàn bộ nhiệm vụ "${activeTask.title}"!`);
      closeWorkspaceTask();
      setActiveTab("plans");
    }
  };

  return (
    <div className="mx-auto flex h-full max-w-[1440px] flex-col gap-3 px-3 sm:px-5 pb-5 pt-1 md:pr-20">
      {/* Compact Workspace Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <button
            onClick={closeWorkspaceTask}
            className="glass-pill flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-stone-300 hover:border-[#e6c87a]/40 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Chọn nhiệm vụ khác
          </button>
          <span className="text-xs font-bold text-stone-100">{activeTask.title}</span>
        </div>

        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[11px] font-semibold text-[#e6c87a]">
          Concept {conceptIdx + 1} / {concepts.length}
        </span>
      </div>

      {/* Split Focus Layout */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT COLUMN (4 cols): Top = Compact Pomodoro | Bottom = Lesson AI Agent Chat */}
        <div className="flex min-h-0 flex-col gap-3.5 lg:col-span-4">
          <div className="glass-panel hidden shrink-0 rounded-3xl p-4 md:block">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-200">
                <Timer className="h-4 w-4 text-[#e6c87a]" />
                <span>Pomodoro Tập trung</span>
              </div>
              <div className="flex rounded-full border border-white/10 bg-black/30 p-0.5 text-[10px]">
                <button
                  onClick={() => {
                    setPomoRunning(false);
                    setPomoMode("focus");
                    setSecondsLeft(25 * 60);
                  }}
                  className={`rounded-full px-2 py-0.5 font-semibold ${
                    pomoMode === "focus" ? "bg-[#e6c87a] text-[#131912]" : "text-stone-400"
                  }`}
                >
                  25p
                </button>
                <button
                  onClick={() => {
                    setPomoRunning(false);
                    setPomoMode("break");
                    setSecondsLeft(5 * 60);
                  }}
                  className={`rounded-full px-2 py-0.5 font-semibold ${
                    pomoMode === "break" ? "bg-emerald-400 text-[#131912]" : "text-stone-400"
                  }`}
                >
                  5p
                </button>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3">
              <div className="font-mono text-3xl font-extrabold tracking-wider text-stone-50">
                {mins}:{secs}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setPomoRunning((r) => !r)}
                  className="flex items-center gap-1.5 rounded-xl bg-[#e6c87a] px-3.5 py-2 text-xs font-bold text-[#131912] hover:brightness-110"
                >
                  {pomoRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{pomoRunning ? "Dừng" : "Chạy"}</span>
                </button>
                <button
                  onClick={() => {
                    setPomoRunning(false);
                    setSecondsLeft(pomoMode === "focus" ? 25 * 60 : 5 * 60);
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-stone-300 hover:bg-white/10"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Bottom-Left: Contextual AI Agent Chat */}
          <button
            type="button"
            onClick={() => setMobileLessonChatOpen(true)}
            aria-label="Hỏi AI về bài giảng này"
            className="fixed bottom-32 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full border border-[#e6c87a]/50 bg-gradient-to-br from-[#1d2b20] to-[#0b100c] text-[#e6c87a] shadow-[0_12px_36px_rgba(0,0,0,0.65)] md:hidden"
          >
            <Bot className="h-6 w-6" />
          </button>
          <div
            className={`glass-panel min-h-0 flex-1 flex-col overflow-hidden rounded-3xl md:static md:z-auto md:flex ${
              mobileLessonChatOpen ? "fixed inset-x-2 bottom-2 top-16 z-50 flex" : "hidden"
            }`}
          >
            <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e6c87a]/20 text-[#e6c87a]">
                <Bot className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-stone-100">Hỏi AI về bài giảng này</div>
                <div className="text-[10px] text-stone-400">Giải đáp trực tiếp không rời khỏi mạch học</div>
              </div>
              <button
                type="button"
                onClick={() => setMobileLessonChatOpen(false)}
                aria-label="Đóng hỏi AI"
                className="flex h-9 w-9 items-center justify-center rounded-full text-stone-300 hover:bg-white/10 md:hidden"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
              {chatMsgs.map((m) => (
                <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[92%] whitespace-pre-line rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                      m.role === "user"
                        ? "bg-[#e6c87a] font-medium text-[#131912]"
                        : "border border-white/10 bg-black/30 text-stone-200"
                    }`}
                  >
                    {m.text || <Loader2 className="h-3.5 w-3.5 animate-spin text-[#e6c87a]" />}
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendLessonQuestion(chatInput);
              }}
              className="flex items-center gap-2 border-t border-white/10 bg-black/30 p-2.5"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Hỏi nhanh về công thức / bước giải..."
                disabled={chatStreaming}
                className="flex-1 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[#e6c87a]/50 focus:outline-none"
              />
              <button
                type="submit"
                disabled={chatStreaming || !chatInput.trim()}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#e6c87a] text-[#131912] disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>

        {/* RIGHT LARGE COLUMN (8 cols): Unified 3-in-1 AI Lesson (No toggle bar; Quiz pops up cleanly when ready!) */}
        <div className="glass-panel relative flex min-h-0 flex-col overflow-hidden rounded-3xl lg:col-span-8">
          <div ref={lessonTopRef} className="flex-1 space-y-5 overflow-y-auto p-4 pb-36 sm:p-6 sm:pb-24">
            {/* Lesson Header */}
            <div className="border-b border-white/10 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e6c87a]/15 px-3 py-1 font-semibold text-[#f4dfa1]">
                  <Sparkles className="h-3.5 w-3.5" /> Bài giảng tổng hợp AI
                </span>
                <span className="flex items-center gap-1 font-mono text-[11px] text-stone-400">
                  <BookOpen className="h-3.5 w-3.5 text-[#e6c87a]" /> {currentConcept.citation}
                </span>
              </div>
              <h2 className="mt-3 text-xl font-bold text-stone-50">{currentConcept.title}</h2>
            </div>

            {/* Section 1: Trực giác & Bản chất lý thuyết */}
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#e6c87a]">
                <GraduationCap className="h-4 w-4" />
                <span>1. Bản chất &amp; Lý thuyết cốt lõi</span>
              </div>
              <p className="text-sm leading-relaxed text-stone-200">{visualPart.intro}</p>
              <p className="rounded-2xl border border-white/10 bg-black/25 p-3.5 text-xs leading-relaxed text-stone-300">
                {formalPart.intro}
              </p>
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <ul className="space-y-2 text-xs leading-relaxed text-stone-200">
                  {[...visualPart.keyPoints, ...formalPart.keyPoints.slice(0, 1)].map((pt, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#e6c87a]" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Section 2: Sơ đồ minh họa & Ví dụ từng bước */}
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                <Lightbulb className="h-4 w-4" />
                <span>2. Minh họa trực quan &amp; Ví dụ</span>
              </div>
              {currentConcept.mermaidCode && (
                <SelfHealingMermaid
                  title={currentConcept.mermaidTitle ?? "Sơ đồ tóm tắt Concept"}
                  code={currentConcept.mermaidCode}
                />
              )}
              <div className="rounded-2xl border border-emerald-400/25 bg-emerald-950/25 p-4">
                <div className="text-xs font-bold text-emerald-300">{visualPart.exampleTitle}</div>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-stone-200">
                  {visualPart.exampleBody}
                </pre>
              </div>
            </section>

            {/* Section 3: Thực chiến đề thi & Bẫy cần tránh */}
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-300">
                <Flame className="h-4 w-4" />
                <span>3. Lưu ý thực chiến &amp; Bẫy hay gặp trong đề thi</span>
              </div>
              <div className="rounded-2xl border border-orange-400/25 bg-orange-950/20 p-4 space-y-2.5">
                <p className="text-xs leading-relaxed text-orange-100">{examPart.intro}</p>
                <ul className="space-y-1.5 text-xs text-stone-200">
                  {examPart.keyPoints.map((pt, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-orange-400" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
                <div className="rounded-xl bg-black/35 p-3 text-xs text-stone-200">
                  <div className="font-bold text-[#f4dfa1]">{examPart.exampleTitle}</div>
                  <pre className="mt-1 whitespace-pre-wrap font-sans text-xs text-stone-300">
                    {examPart.exampleBody}
                  </pre>
                </div>
              </div>
            </section>
          </div>

          {/* Sticky Bottom-Right Confirmation Button -> Opens Closed-Book Quiz Modal */}
          <div className="absolute bottom-0 left-0 right-0 flex flex-col gap-2.5 border-t border-white/10 bg-[#0d140f]/95 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-3.5 backdrop-blur-xl">
            <div className="flex min-w-0 items-center gap-2 text-xs text-stone-400">
              <Lock className="h-3.5 w-3.5 text-[#e6c87a]" />
              <span>Khi xác nhận đã học xong, Quiz 4 câu sẽ bật pop-up che lý thuyết để kiểm tra thực chất.</span>
            </div>
            <button
              onClick={() => {
                setAnswers({});
                setQuizSubmitted(false);
                setQuizModalOpen(true);
              }}
              className="flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#e6c87a] px-5 py-2.5 text-xs font-bold text-[#131912] shadow-lg transition hover:brightness-110"
            >
              <span>Đã học xong • Kiểm tra 4 câu</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* CLOSED-BOOK POP-UP QUIZ MODAL (Blocks view of theory behind strong frosted backdrop) */}
      {quizModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060a07]/90 p-4 backdrop-blur-2xl">
          <div className="glass-panel flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-[28px] border-[#e6c87a]/35 shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-semibold text-[#e6c87a]">
                  <Lock className="h-3.5 w-3.5" />
                  <span>CHẾ ĐỘ KIỂM TRA ĐÓNG SÁCH • {currentConcept.title}</span>
                </div>
                <h3 className="mt-0.5 text-base font-bold text-stone-50">
                  Trả lời nhanh {totalQuestions} câu để mở khóa {isLastConcept ? "Hoàn thành nhiệm vụ" : "Concept tiếp theo"}
                </h3>
              </div>

              <button
                onClick={() => setQuizModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-stone-300 hover:bg-white/15 hover:text-white"
                title="Đóng để xem lại bài giảng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Questions Body */}
            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              {currentConcept.quiz.map((q, qIdx) => {
                const picked = answers[q.id];
                return (
                  <div key={q.id} className="rounded-2xl border border-white/10 bg-black/35 p-4">
                    <div className="text-xs font-semibold text-stone-100">
                      Câu {qIdx + 1}. {q.question}
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {q.options.map((opt, optIdx) => {
                        const chosen = picked === optIdx;
                        let cls = "border-white/10 bg-white/[0.04] text-stone-300 hover:border-white/25";
                        if (!quizSubmitted && chosen) {
                          cls = "border-[#e6c87a] bg-[#e6c87a]/15 text-[#f4dfa1] font-semibold";
                        } else if (quizSubmitted) {
                          if (optIdx === q.correctIndex) {
                            cls = "border-emerald-400/60 bg-emerald-500/15 text-emerald-200 font-semibold";
                          } else if (chosen && optIdx !== q.correctIndex) {
                            cls = "border-rose-400/60 bg-rose-500/15 text-rose-200";
                          }
                        }
                        return (
                          <button
                            key={optIdx}
                            disabled={quizSubmitted}
                            onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                            className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs transition ${cls}`}
                          >
                            <span>
                              <b className="mr-1.5 font-mono">{String.fromCharCode(65 + optIdx)}.</b>
                              {opt}
                            </span>
                            {quizSubmitted && optIdx === q.correctIndex && (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                            )}
                            {quizSubmitted && chosen && optIdx !== q.correctIndex && (
                              <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {quizSubmitted && (
                      <p className="mt-2.5 rounded-xl bg-white/5 px-3 py-2 text-[11px] leading-relaxed text-stone-300">
                        <b className="text-[#e6c87a]">Giải thích:</b> {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-black/40 px-6 py-4">
              {!quizSubmitted ? (
                <>
                  <span className="text-xs text-stone-400">
                    Đã chọn {answeredCount} / {totalQuestions} câu
                  </span>
                  <button
                    onClick={handleGradeConceptQuiz}
                    disabled={answeredCount < totalQuestions}
                    className="rounded-2xl bg-[#e6c87a] px-6 py-2.5 text-xs font-bold text-[#131912] shadow-lg transition hover:brightness-110 disabled:opacity-40"
                  >
                    Nộp bài &amp; Kiểm tra kết quả
                  </button>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-emerald-500/20 px-3 py-1 font-mono text-xs font-bold text-emerald-300">
                      Kết quả: {correctCount}/{totalQuestions} câu đúng
                    </span>
                    <button
                      onClick={() => setQuizModalOpen(false)}
                      className="text-xs font-medium text-stone-400 underline hover:text-stone-200"
                    >
                      Đóng để đọc lại lý thuyết
                    </button>
                  </div>
                  <button
                    onClick={handleNextConcept}
                    className="flex items-center gap-2 rounded-2xl bg-[#e6c87a] px-6 py-2.5 text-xs font-bold text-[#131912] shadow-lg transition hover:brightness-110"
                  >
                    <span>{isLastConcept ? "Hoàn thành nhiệm vụ ✓" : "Concept tiếp theo"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
