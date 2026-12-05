"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useIsMobile } from "@/lib/use-is-mobile";
import {
  ArrowRight,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  Flame,
  GraduationCap,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
  ChevronDown,
} from "lucide-react";
import { CalendarEvent, CalendarEventType } from "@/contracts/api";
import { useWorkspace } from "@/store/workspace-store";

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

const EVENT_DOT_STYLE: Record<CalendarEventType, string> = {
  exam: "bg-rose-400",
  deadline: "bg-orange-400",
  lab: "bg-sky-400",
  study: "bg-[#e6c87a]",
  personal: "bg-purple-400",
};

const EVENT_BADGE_STYLE: Record<CalendarEventType, string> = {
  exam: "bg-rose-500/25 text-rose-200 border-rose-400/40",
  deadline: "bg-orange-500/20 text-orange-200 border-orange-400/35",
  lab: "bg-sky-500/20 text-sky-200 border-sky-400/35",
  study: "bg-[#e6c87a]/20 text-[#f4dfa1] border-[#e6c87a]/35",
  personal: "bg-purple-500/20 text-purple-200 border-purple-400/35",
};

interface DisplayCalendarEvent {
  id: string;
  date: string;
  time: string;
  startTimeRaw?: string;
  endTimeRaw?: string | null;
  courseId?: string | null;
  title: string;
  description?: string;
  courseCode: string;
  type: CalendarEventType;
  deletable: boolean;
  syncStatus?: CalendarEvent["syncStatus"];
}

/**
 * TAB 1 — Second Brain Overview (v2.1):
 * - Proactive Event Creation / Deletion backed by local DB first
 * - Optional 1-click Google Calendar Sync status (runs 100% standalone if not connected)
 * - Right Overall Progress Panel linking straight to Tab 2 (Plans)
 */
export function SecondBrainDashboard() {
  const {
    profile,
    courses,
    allGraphs,
    allSchedules,
    calendarEvents,
    createCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    syncGoogleCalendar,
    setActiveTab,
    setActiveCourseId,
  } = useWorkspace();

  const [selectedDay, setSelectedDay] = useState<number>(6);
  const isMobile = useIsMobile();
  // Upcoming list: events grouped per day; extra same-day events shown on click (touch) or hover (desktop)
  const [expandedDates, setExpandedDates] = useState<Set<string>>(new Set());
  const [highlightDate, setHighlightDate] = useState<string | null>(null);
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (highlightTimer.current) clearTimeout(highlightTimer.current);
  }, []);
  const toggleDateGroup = (date: string) =>
    setExpandedDates((prev) => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  /** Mobile: tapping a calendar day scrolls to that day's events below and pulses them. */
  const focusDayInList = (date: string) => {
    const el = document.getElementById(`upcoming-${date}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setExpandedDates((prev) => new Set(prev).add(date));
    setHighlightDate(date);
    if (highlightTimer.current) clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => setHighlightDate(null), 2600);
  };
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Create / Edit Event Form State
  const [evTitle, setEvTitle] = useState("");
  const [evDate, setEvDate] = useState("2026-12-06");
  const [evTime, setEvTime] = useState("19:30");
  const [evEndTime, setEvEndTime] = useState("21:00");
  const [evType, setEvType] = useState<CalendarEventType>("study");
  const [evCourseId, setEvCourseId] = useState<string>("");
  const [evDesc, setEvDesc] = useState("");
  const [savingEvent, setSavingEvent] = useState(false);

  const openCreateModalForDay = (day: number) => {
    const padded = String(day).padStart(2, "0");
    setEditingEventId(null);
    setEvTitle("");
    setEvDate(`2026-12-${padded}`);
    setEvTime("19:30");
    setEvEndTime("21:00");
    setEvType("study");
    setEvCourseId("");
    setEvDesc("");
    setShowCreateModal(true);
  };

  const openEditModal = (ev: DisplayCalendarEvent) => {
    setEditingEventId(ev.id);
    setEvTitle(ev.title);
    setEvDate(ev.date);
    setEvTime(ev.startTimeRaw ?? "19:30");
    setEvEndTime(ev.endTimeRaw ?? "");
    setEvType(ev.type);
    setEvCourseId(ev.courseId ?? "");
    setEvDesc(ev.description ?? "");
    setShowCreateModal(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    setSavingEvent(true);
    try {
      const payload = {
        courseId: evCourseId || null,
        eventDate: evDate,
        eventTime: evTime,
        endTime: evEndTime || null,
        title: evTitle.trim(),
        description: evDesc.trim(),
        eventType: evType,
      };
      if (editingEventId) {
        await updateCalendarEvent(editingEventId, payload);
      } else {
        await createCalendarEvent(payload);
      }
      setEditingEventId(null);
      setEvTitle("");
      setEvDesc("");
      setShowCreateModal(false);
    } finally {
      setSavingEvent(false);
    }
  };

  const handleGoogleSync = async () => {
    setSyncing(true);
    try {
      await syncGoogleCalendar(true);
    } finally {
      setSyncing(false);
    }
  };

  // Merge user's local DB calendar events + planned AI study schedules
  const allEvents = useMemo<DisplayCalendarEvent[]>(() => {
    const fromDb: DisplayCalendarEvent[] = calendarEvents.map((ev) => ({
      id: ev.id,
      date: ev.eventDate,
      time: ev.endTime ? `${ev.eventTime} – ${ev.endTime}` : ev.eventTime,
      startTimeRaw: ev.eventTime,
      endTimeRaw: ev.endTime ?? null,
      courseId: ev.courseId ?? null,
      title: ev.title,
      description: ev.description,
      courseCode:
        ev.courseCode ??
        courses.find((c) => c.id === ev.courseId)?.code ??
        (ev.eventType === "personal" ? "CÁ NHÂN" : "LỊCH"),
      type: ev.eventType,
      deletable: true,
      syncStatus: ev.syncStatus,
    }));

    const fromPlans: DisplayCalendarEvent[] = allSchedules
      .filter((s) => s.status !== "DONE")
      .map((s) => ({
        id: s.id,
        date: s.scheduledDate,
        time: `${s.durationMinutes}p`,
        title: s.title,
        courseCode: courses.find((c) => c.id === s.courseId)?.code ?? s.courseId.toUpperCase(),
        type: "study" as const,
        deletable: false,
      }));

    const existingKeys = new Set(fromDb.map((e) => `${e.date}-${e.title}`));
    const merged = [...fromDb];
    for (const p of fromPlans) {
      if (!existingKeys.has(`${p.date}-${p.title}`)) merged.push(p);
    }
    return merged.sort((a, b) => a.date.localeCompare(b.date));
  }, [calendarEvents, allSchedules, courses]);

  const eventsByDay = useMemo(() => {
    const map = new Map<number, DisplayCalendarEvent[]>();
    for (const ev of allEvents) {
      if (!ev.date.startsWith("2026-12-")) continue;
      const day = Number(ev.date.split("-")[2]);
      map.set(day, [...(map.get(day) ?? []), ev]);
    }
    return map;
  }, [allEvents]);

  const eventGroups = useMemo(() => {
    const groups: Array<{ date: string; events: DisplayCalendarEvent[] }> = [];
    for (const ev of allEvents) {
      const last = groups[groups.length - 1];
      if (last && last.date === ev.date) last.events.push(ev);
      else groups.push({ date: ev.date, events: [ev] });
    }
    // nearest plan of the day first (by start time)
    for (const g of groups) g.events.sort((a, b) => (a.startTimeRaw ?? a.time).localeCompare(b.startTimeRaw ?? b.time));
    return groups;
  }, [allEvents]);

  const calendarCells = useMemo(() => {
    const cells: Array<number | null> = [null];
    for (let d = 1; d <= 31; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, []);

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

  const renderEventRow = (
    ev: DisplayCalendarEvent,
    { nested, sameDayCount, expanded }: { nested: boolean; sameDayCount: number; expanded: boolean }
  ) => (
                <div
                  key={ev.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition hover:border-white/20 ${
                    nested ? "border-white/5 bg-black/15" : "border-white/10 bg-black/25"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-16 shrink-0 rounded-xl py-1.5 text-center font-mono text-xs font-bold ${
                        nested ? "text-transparent" : "bg-white/5 text-stone-200"
                      }`}
                    >
                      {ev.date.slice(8)}/{ev.date.slice(5, 7)}
                      {!nested && sameDayCount > 1 && (
                        <div className="mt-0.5 font-sans text-[9px] font-semibold text-[#e6c87a]">{sameDayCount} lịch</div>
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${EVENT_BADGE_STYLE[ev.type]}`}>
                          {ev.courseCode}
                        </span>
                        <span className="text-xs font-semibold text-stone-100">{ev.title}</span>
                        {ev.syncStatus === "synced" && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-semibold text-emerald-300">
                            Google Calendar
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-stone-400">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {ev.time}
                        </span>
                        {ev.description && <span className="truncate text-stone-500">• {ev.description}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {!nested && sameDayCount > 1 && (
                      <button
                        type="button"
                        onClick={() => toggleDateGroup(ev.date)}
                        aria-expanded={expanded}
                        className="inline-flex items-center gap-1 rounded-full border border-[#e6c87a]/30 bg-[#e6c87a]/10 px-2.5 py-1 text-[10px] font-semibold text-[#f4dfa1] transition hover:bg-[#e6c87a]/20"
                      >
                        +{sameDayCount - 1} cùng ngày
                        <ChevronDown className={`h-3 w-3 transition-transform ${expanded ? "rotate-180" : ""}`} />
                      </button>
                    )}
                    {ev.type === "exam" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-1 text-[10px] font-bold text-rose-200">
                        <Flame className="h-3 w-3" /> Kỳ thi quan trọng
                      </span>
                    )}
                    {ev.deletable && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(ev)}
                          title="Chỉnh sửa sự kiện"
                          className="rounded-lg p-1.5 text-stone-500 transition hover:bg-[#e6c87a]/15 hover:text-[#e6c87a]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCalendarEvent(ev.id)}
                          title="Xóa sự kiện"
                          className="rounded-lg p-1.5 text-stone-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
  );

  return (
    <div className="mx-auto h-full max-w-[1380px] overflow-y-auto px-3 sm:px-6 pb-16 pt-2 md:pr-20">
      {/* Centered Greeting Banner */}
      <div className="mb-6 text-center">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1 text-[11px] font-medium text-[#e6c87a]">
          <Sparkles className="h-3 w-3" />
          <span>Học kỳ HK261 • {profile?.major ?? "Khoa học Máy tính"}</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-stone-50 sm:text-3xl">
          Chào {profile?.displayName ?? "Minh Khoa"}, bức tranh học tập của bạn hôm nay
        </h1>
      </div>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT (8 cols): Proactive Large Calendar + Upcoming Events */}
        <div className="space-y-5 lg:col-span-8">
          <div className="glass-panel rounded-3xl p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#e6c87a]/15 text-[#e6c87a]">
                  <CalendarIcon className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-stone-100">Tháng 12, 2026</h2>
                  <p className="text-[11px] text-stone-400">
                    Lưu độc lập trên cơ sở dữ liệu riêng • Tùy chọn đồng bộ Google Calendar
                  </p>
                </div>
              </div>

              {/* Action Controls: Google Calendar Sync + Create Event */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGoogleSync}
                  disabled={syncing}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition ${
                    profile?.googleCalendarConnected
                      ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                      : "border-white/15 bg-white/5 text-stone-200 hover:border-[#e6c87a]/45 hover:bg-white/10"
                  }`}
                >
                  {profile?.googleCalendarConnected ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                  )}
                  <span>
                    {syncing
                      ? "Đang đồng bộ..."
                      : profile?.googleCalendarConnected
                        ? "Đã đồng bộ Google Calendar"
                        : "Đồng bộ Google Calendar"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openCreateModalForDay(selectedDay)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#e6c87a] px-3.5 py-1.5 text-xs font-bold text-[#131912] shadow transition hover:brightness-110"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tạo lịch / Sự kiện</span>
                </button>
              </div>
            </div>

            {/* Color Legend */}
            <div className="mb-3 flex flex-wrap items-center gap-3 text-[10px]">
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
              <span className="flex items-center gap-1 text-purple-300">
                <span className="h-2 w-2 rounded-full bg-purple-400" /> Cá nhân
              </span>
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
                    onClick={() => {
                      setSelectedDay(day);
                      if (isMobile && dayEvents.length > 0) focusDayInList(dayEvents[0].date);
                    }}
                    onDoubleClick={() => openCreateModalForDay(day)}
                    title="Bấm để chọn ngày, nhấp đúp để thêm sự kiện nhanh"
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

                    {dayEvents.length > 0 && (
                      <div className="mt-auto flex w-full flex-wrap gap-1 pt-1.5 md:hidden" aria-hidden="true">
                        {dayEvents.slice(0, 4).map((ev) => (
                          <span key={ev.id} className={`h-1.5 w-1.5 rounded-full ${EVENT_DOT_STYLE[ev.type]}`} />
                        ))}
                      </div>
                    )}
                    <div className="mt-1.5 hidden w-full space-y-1 md:block">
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

          {/* Upcoming Events Timeline */}
          <div className="glass-panel rounded-3xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-4.5 w-4.5 text-[#e6c87a]" />
                <h2 className="text-sm font-bold text-stone-100">Sự kiện &amp; Lịch học Sắp tới</h2>
              </div>
              <button
                onClick={() => setActiveTab("plans")}
                className="text-xs font-semibold text-[#e6c87a] hover:underline"
              >
                Quản lý kế hoạch chi tiết →
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {eventGroups.map(({ date, events }) => {
                const expanded = expandedDates.has(date);
                const [first, ...rest] = events;
                return (
                  <div
                    key={date}
                    id={`upcoming-${date}`}
                    className={`group/day scroll-mt-24 space-y-1.5 rounded-2xl transition-shadow duration-500 ${
                      highlightDate === date ? "ring-2 ring-[#e6c87a] ring-offset-2 ring-offset-[#0d140f] animate-pulse" : ""
                    }`}
                  >
                    {renderEventRow(first, { nested: false, sameDayCount: events.length, expanded })}
                    {rest.length > 0 && (
                      <div className={`space-y-1.5 ${expanded ? "block" : "hidden md:group-hover/day:block"}`}>
                        {rest.map((ev) => renderEventRow(ev, { nested: true, sameDayCount: events.length, expanded }))}
                      </div>
                    )}
                  </div>
                );
              })}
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

              <div className="mt-5 flex flex-col items-center rounded-2xl border border-white/10 bg-black/25 py-5">
                <CircularProgressRing percent={overallProgress} size={112} stroke={9} color="#e6c87a" />
                <div className="mt-3 text-xs font-semibold text-stone-100">Mức độ sẵn sàng toàn kỳ</div>
                <div className="mt-0.5 text-[11px] text-stone-400">
                  Mục tiêu GPA {profile?.targetGpa.toFixed(1) ?? "3.6"} • Đang bám sát lộ trình
                </div>
              </div>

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

      {/* CREATE / EDIT CALENDAR EVENT MODAL (Standalone Local DB + Ready for Google Calendar Sync) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060a07]/85 p-4 backdrop-blur-xl">
          <form
            onSubmit={handleSaveEvent}
            className="glass-panel w-full max-w-md overflow-hidden rounded-[28px] border-[#e6c87a]/40 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-stone-50">
                  {editingEventId ? "Chỉnh sửa Sự kiện Lịch" : "Tạo Lịch & Sự kiện mới"}
                </h3>
                <p className="text-[11px] text-stone-400">Lưu vào cơ sở dữ liệu lịch riêng (có thể đồng bộ Google Calendar)</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingEventId(null);
                  setShowCreateModal(false);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-stone-300 hover:bg-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 p-6 text-xs">
              <div>
                <label className="mb-1 block font-medium text-stone-300">Tiêu đề sự kiện</label>
                <input
                  type="text"
                  required
                  placeholder="VD: Tự giải đề Giữa kỳ CO2003 năm 2024"
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2.5 text-stone-100 placeholder:text-stone-500 focus:border-[#e6c87a]/55 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block font-medium text-stone-300">Ngày</label>
                  <input
                    type="date"
                    required
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/35 px-2.5 py-2 text-stone-100 focus:border-[#e6c87a]/55 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-stone-300">Bắt đầu</label>
                  <input
                    type="time"
                    required
                    value={evTime}
                    onChange={(e) => setEvTime(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/35 px-2.5 py-2 text-stone-100 focus:border-[#e6c87a]/55 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-stone-300">Kết thúc</label>
                  <input
                    type="time"
                    value={evEndTime}
                    onChange={(e) => setEvEndTime(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/35 px-2.5 py-2 text-stone-100 focus:border-[#e6c87a]/55 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block font-medium text-stone-300">Loại sự kiện</label>
                  <select
                    value={evType}
                    onChange={(e) => setEvType(e.target.value as CalendarEventType)}
                    className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2.5 text-stone-100 focus:border-[#e6c87a]/55 focus:outline-none"
                  >
                    <option value="study" className="bg-[#121914]">Kế hoạch tự học</option>
                    <option value="exam" className="bg-[#121914]">Lịch thi</option>
                    <option value="deadline" className="bg-[#121914]">Deadline nộp bài</option>
                    <option value="lab" className="bg-[#121914]">Thực hành / Lab</option>
                    <option value="personal" className="bg-[#121914]">Lịch cá nhân</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-stone-300">Môn học liên quan</label>
                  <select
                    value={evCourseId}
                    onChange={(e) => setEvCourseId(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2.5 text-stone-100 focus:border-[#e6c87a]/55 focus:outline-none"
                  >
                    <option value="" className="bg-[#121914]">Không gắn môn</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id} className="bg-[#121914]">
                        {c.code} — {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium text-stone-300">Ghi chú (tùy chọn)</label>
                <textarea
                  rows={2}
                  placeholder="Phòng học, tài liệu cần mang theo hoặc mục tiêu buổi học..."
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/35 p-2.5 text-stone-100 placeholder:text-stone-500 focus:border-[#e6c87a]/55 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-white/10 bg-black/35 px-6 py-4">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-stone-300 hover:bg-white/10"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingEvent}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#e6c87a] px-5 py-2 text-xs font-bold text-[#131912] shadow transition hover:brightness-110 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>
                  {savingEvent
                    ? "Đang lưu..."
                    : editingEventId
                      ? "Cập nhật Sự kiện"
                      : "Lưu vào Lịch"}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
