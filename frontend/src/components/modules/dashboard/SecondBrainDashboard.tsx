"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, Calendar as CalendarIcon, Clock, Flame, GraduationCap, Sparkles } from "lucide-react";
import { useWorkspace } from "@/store/workspace-store";
import { SCHOOL_EVENTS, SchoolCalendarEvent } from "@/services/workspace-lessons";

const WEEKDAYS = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "CN"];

function CircularProgressRing({
  percent,
  size = 64,
  stroke = 6,
  color = "#e6c87a",
}: {
  percent: number;
  size?: number;
  stroke?: number;
  color?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - Math.min(100, Math.max(0, percent)) / 100);
  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute font-mono text-xs font-bold text-stone-100">{percent}%</span>
    </div>
  );
}

const EVENT_BADGE_STYLE: Record<SchoolCalendarEvent["type"], string> = {
  exam: "bg-rose-500/25 text-rose-200 border-rose-400/40",
  deadline: "bg-orange-500/20 text-orange-200 border-orange-400/35",
  lab: "bg-sky-500/20 text-sky-200 border-sky-400/35",
  study: "bg-[#e6c87a]/20 text-[#f4dfa1] border-[#e6c87a]/35",
};

/**
 * TAB 1 — Second Brain Overview (Exact match to Team Wireframe 1):
 * - Centered Personal Greeting
 * - Left (Big): Large Calendar with embedded events + Scrollable Upcoming School Events below
 * - Right: Overall Progress Panel with circular rings linking straight to Tab 2 (Plans)
 */
export function SecondBrainDashboard() {
  const { profile, courses, allGraphs, allSchedules, setActiveTab, setActiveCourseId } = useWorkspace();
  const [selectedDay, setSelectedDay] = useState<number>(6);

  // Merge school events + planned AI study schedules into the large calendar
  const allEvents = useMemo<SchoolCalendarEvent[]>(() => {
    const fromPlans: SchoolCalendarEvent[] = allSchedules
      .filter((s) => s.status !== "DONE")
      .map((s) => ({
        id: s.id,
        date: s.scheduledDate,
        time: `${s.durationMinutes}p`,
        title: s.title,
        courseCode: courses.find((c) => c.id === s.courseId)?.code ?? s.courseId.toUpperCase(),
        type: "study" as const,
      }));
    const existingKeys = new Set(SCHOOL_EVENTS.map((e) => `${e.date}-${e.title}`));
    const merged = [...SCHOOL_EVENTS];
    for (const p of fromPlans) {
      if (!existingKeys.has(`${p.date}-${p.title}`)) merged.push(p);
    }
    return merged.sort((a, b) => a.date.localeCompare(b.date));
  }, [allSchedules, courses]);

  const eventsByDay = useMemo(() => {
    const map = new Map<number, SchoolCalendarEvent[]>();
    for (const ev of allEvents) {
      if (!ev.date.startsWith("2026-12-")) continue;
      const day = Number(ev.date.split("-")[2]);
      map.set(day, [...(map.get(day) ?? []), ev]);
    }
    return map;
  }, [allEvents]);

  // December 2026 starts on Tuesday -> 1 leading blank cell for Mon..Sun grid
  const calendarCells = useMemo(() => {
    const cells: Array<number | null> = [null];
    for (let d = 1; d <= 31; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, []);

  // Compute overall + per-course progress for the Right Progress Panel
  const courseProgressList = useMemo(() => {
    return courses.map((course) => {
      const nodes = allGraphs[course.id]?.nodes ?? [];
      const masteryPct = nodes.length
        ? Math.round((nodes.reduce((s, n) => s + n.masteryScore, 0) / nodes.length) * 100)
        : 0;
      const redCount = nodes.filter((n) => n.heatmapColor === "red").length;
      return { course, masteryPct, redCount, totalNodes: nodes.length };
    });
  }, [courses, allGraphs]);

  const overallProgress = useMemo(() => {
    if (courseProgressList.length === 0) return 0;
    return Math.round(
      courseProgressList.reduce((acc, item) => acc + item.masteryPct, 0) / courseProgressList.length
    );
  }, [courseProgressList]);

  const donePlans = allSchedules.filter((s) => s.status === "DONE").length;

  return (
    <div className="mx-auto h-full max-w-[1380px] overflow-y-auto px-6 pb-16 pt-2 pr-20">
      {/* Centered Greeting Banner (per Wireframe 1) */}
      <div className="mb-6 text-center">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1 text-[11px] font-medium text-[#e6c87a]">
          <Sparkles className="h-3 w-3" />
          <span>Học kỳ HK261 • {profile?.major ?? "Khoa học Máy tính"}</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-stone-50 sm:text-3xl">
          Chào {profile?.displayName ?? "Minh Khoa"}, bức tranh học tập của bạn hôm nay
        </h1>
      </div>

      {/* Main Two-Column Layout per Wireframe 1: Large Calendar (Left) + Overall Progress (Right) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT (8 cols): Large Full Calendar + Upcoming School Events Below */}
        <div className="space-y-5 lg:col-span-8">
          {/* Large Calendar Card */}
          <div className="glass-panel rounded-3xl p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#e6c87a]/15 text-[#e6c87a]">
                  <CalendarIcon className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-stone-100">Tháng 12, 2026</h2>
                  <p className="text-[11px] text-stone-400">Lịch học, deadline BTL, lịch thi &amp; kế hoạch cá nhân</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[10px]">
                <span className="flex items-center gap-1 text-rose-300">
                  <span className="h-2 w-2 rounded-full bg-rose-400" /> Thi
                </span>
                <span className="flex items-center gap-1 text-orange-300">
                  <span className="h-2 w-2 rounded-full bg-orange-400" /> Deadline
                </span>
                <span className="flex items-center gap-1 text-sky-300">
                  <span className="h-2 w-2 rounded-full bg-sky-400" /> Lab
                </span>
                <span className="flex items-center gap-1 text-[#f4dfa1]">
                  <span className="h-2 w-2 rounded-full bg-[#e6c87a]" /> Kế hoạch ôn
                </span>
              </div>
            </div>

            {/* Weekday Header */}
            <div className="mb-2 grid grid-cols-7 gap-2 text-center text-[11px] font-semibold text-stone-400">
              {WEEKDAYS.map((w) => (
                <div key={w}>{w}</div>
              ))}
            </div>

            {/* Large Calendar Cells */}
            <div className="grid grid-cols-7 gap-2">
              {calendarCells.map((day, idx) => {
                if (!day) return <div key={`b-${idx}`} className="min-h-[76px] rounded-2xl bg-white/[0.015]" />;
                const dayEvents = eventsByDay.get(day) ?? [];
                const isToday = day === 5;
                const isSelected = day === selectedDay;
                const hasExam = dayEvents.some((e) => e.type === "exam");

                return (
                  <button
                    key={day}
                    onClick={() => setSelectedDay(day)}
                    className={`flex min-h-[76px] flex-col items-start rounded-2xl border p-2 text-left transition ${
                      isSelected
                        ? "border-[#e6c87a] bg-[#e6c87a]/15 shadow-md"
                        : hasExam
                          ? "border-rose-400/45 bg-rose-500/10 hover:bg-rose-500/15"
                          : isToday
                            ? "border-emerald-400/50 bg-emerald-500/10"
                            : "border-white/5 bg-black/25 hover:border-white/20 hover:bg-white/[0.05]"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className={`font-mono text-xs font-bold ${
                          isSelected ? "text-[#f4dfa1]" : isToday ? "text-emerald-300" : "text-stone-200"
                        }`}
                      >
                        {day}
                      </span>
                      {isToday && (
                        <span className="rounded bg-emerald-400/20 px-1 text-[9px] font-bold text-emerald-200">
                          Nay
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 w-full space-y-1">
                      {dayEvents.slice(0, 2).map((ev) => (
                        <div
                          key={ev.id}
                          className={`truncate rounded-md border px-1.5 py-0.5 text-[9px] font-semibold ${EVENT_BADGE_STYLE[ev.type]}`}
                        >
                          {ev.courseCode}: {ev.title}
                        </div>
                      ))}
                      {dayEvents.length > 2 && (
                        <div className="text-[9px] font-medium text-stone-400">+{dayEvents.length - 2} khác</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Upcoming School Events Timeline (Scroll down below Calendar) */}
          <div className="glass-panel rounded-3xl p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-4.5 w-4.5 text-[#e6c87a]" />
                <h2 className="text-sm font-bold text-stone-100">Sự kiện &amp; Cột mốc Sắp tới ở Trường</h2>
              </div>
              <button
                onClick={() => setActiveTab("plans")}
                className="text-xs font-semibold text-[#e6c87a] hover:underline"
              >
                Quản lý kế hoạch chi tiết →
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {allEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-3 transition hover:border-white/20"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-16 shrink-0 rounded-xl bg-white/5 py-1.5 text-center font-mono text-xs font-bold text-stone-200">
                      {ev.date.slice(8)}/12
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${EVENT_BADGE_STYLE[ev.type]}`}>
                          {ev.courseCode}
                        </span>
                        <span className="text-xs font-semibold text-stone-100">{ev.title}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-stone-400">
                        <Clock className="h-3 w-3" /> {ev.time}
                      </div>
                    </div>
                  </div>

                  {ev.type === "exam" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-1 text-[10px] font-bold text-rose-200">
                      <Flame className="h-3 w-3" /> Kỳ thi quan trọng
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT (4 cols): Overall Progress Panel -> Links directly to Tab 2 (Plans) */}
        <div className="lg:col-span-4">
          <div className="glass-panel sticky top-4 flex flex-col justify-between rounded-3xl p-5">
            <div>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-stone-100">Progress Tổng thể</h2>
                  <p className="text-[11px] text-stone-400">Toàn bộ tiến độ học kỳ HK261</p>
                </div>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-300">
                  {donePlans}/{allSchedules.length} task
                </span>
              </div>

              {/* Hero Overall Circular Ring */}
              <div className="mt-5 flex flex-col items-center rounded-2xl border border-white/10 bg-black/25 py-5">
                <CircularProgressRing percent={overallProgress} size={112} stroke={9} color="#e6c87a" />
                <div className="mt-3 text-xs font-semibold text-stone-100">Mức độ sẵn sàng toàn kỳ</div>
                <div className="mt-0.5 text-[11px] text-stone-400">
                  Mục tiêu GPA {profile?.targetGpa.toFixed(1) ?? "3.6"} • Đang bám sát lộ trình
                </div>
              </div>

              {/* Per-Subject Circular Progress List (bounded scroll for 15+ courses) */}
              <div className="mt-4 max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
                {courseProgressList.map(({ course, masteryPct, redCount, totalNodes }) => (
                  <button
                    key={course.id}
                    onClick={() => {
                      setActiveCourseId(course.id);
                      setActiveTab("plans");
                    }}
                    className="group flex w-full items-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-left transition hover:border-[#e6c87a]/45 hover:bg-white/[0.08]"
                  >
                    <CircularProgressRing
                      percent={masteryPct}
                      size={52}
                      stroke={5}
                      color={masteryPct >= 75 ? "#34d399" : masteryPct >= 50 ? "#e6c87a" : "#fb7185"}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-[10px] font-bold text-[#e6c87a]">{course.code}</div>
                      <div className="truncate text-xs font-semibold text-stone-100">{course.title}</div>
                      <div className="mt-0.5 text-[11px] text-stone-400">
                        {totalNodes} chủ đề •{" "}
                        <span className={redCount > 0 ? "text-rose-300" : "text-emerald-300"}>
                          {redCount > 0 ? `${redCount} phần cần củng cố` : "Ổn định"}
                        </span>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-stone-500 transition group-hover:translate-x-0.5 group-hover:text-[#e6c87a]" />
                  </button>
                ))}
              </div>
            </div>

            {/* Direct Link to Tab 2 (Plans) */}
            <button
              onClick={() => setActiveTab("plans")}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#e6c87a] py-3 text-xs font-bold text-[#131912] shadow-lg transition hover:brightness-110"
            >
              <span>Xem Lịch &amp; Kế hoạch Chi tiết</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
