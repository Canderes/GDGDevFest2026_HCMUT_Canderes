"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Play,
  Search,
  Sparkles,
} from "lucide-react";
import { useWorkspace } from "@/store/workspace-store";
import { CourseSelectorDropdown } from "@/components/common/CourseSelectorDropdown";

/**
 * TAB 2 — Lịch & Kế hoạch (Exact match to Team Wireframe 2):
 * - Left: Bảng từng môn (same rich subject cards from previous Tab 1)
 * - Right: Filter bar (All | từng môn) + Task list (launches directly into Tab 3 Workspace) + Completion footer bar
 */
export function CalendarPlanView() {
  const {
    courses,
    allGraphs,
    allSchedules,
    toggleScheduleStatus,
    openTaskInWorkspace,
    triggerChatPrompt,
    setActiveCourseId,
    highlightNodes,
  } = useWorkspace();

  const [selectedCourseFilter, setSelectedCourseFilter] = useState<string>("ALL");
  const [courseSearch, setCourseSearch] = useState<string>("");

  const countByCourse = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of courses) {
      map[c.id] = allSchedules.filter((s) => s.courseId === c.id).length;
    }
    return map;
  }, [courses, allSchedules]);

  const visibleCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    if (!q) return courses;
    return courses.filter(
      (c) => c.code.toLowerCase().includes(q) || c.title.toLowerCase().includes(q)
    );
  }, [courses, courseSearch]);

  const filteredTasks = useMemo(() => {
    const list =
      selectedCourseFilter === "ALL"
        ? allSchedules
        : allSchedules.filter((s) => s.courseId === selectedCourseFilter);
    return [...list].sort((a, b) => {
      if (a.status === "DONE" && b.status !== "DONE") return 1;
      if (a.status !== "DONE" && b.status === "DONE") return -1;
      return b.priorityScore - a.priorityScore;
    });
  }, [allSchedules, selectedCourseFilter]);

  const doneCount = filteredTasks.filter((t) => t.status === "DONE").length;
  const totalCount = filteredTasks.length;
  const completionPct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;

  return (
    <div className="mx-auto h-full max-w-[1380px] overflow-y-auto px-3 sm:px-6 pb-14 pt-2 md:pr-20">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-100">Lịch &amp; Kế hoạch Học tập</h1>
          <p className="mt-0.5 text-xs text-stone-400">
            Theo dõi từng môn học bên trái, lọc và hoàn thành dứt điểm danh sách nhiệm vụ bên phải
          </p>
        </div>

        <button
          onClick={() =>
            triggerChatPrompt(
              "Dựa trên tiến độ từng môn hiện tại, hãy đề xuất thêm nhiệm vụ ôn tập ưu tiên vào kế hoạch!"
            )
          }
          className="flex items-center gap-1.5 rounded-full bg-[#e6c87a] px-4 py-2 text-xs font-bold text-[#131912] shadow-md transition hover:brightness-110"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Tối ưu kế hoạch cùng AI</span>
        </button>
      </div>

      {/* Exact Wireframe 2 Split: Left = Từng môn | Right = Filter + Tasks + Completion Bar */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT (4 cols): Bảng từng môn */}
        <div className="space-y-3 lg:col-span-4">
          <div className="glass-panel rounded-3xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-100">Các môn trong học kỳ</h2>
              <span className="text-[11px] text-stone-400">{courses.length} môn</span>
            </div>

            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={courseSearch}
                onChange={(e) => setCourseSearch(e.target.value)}
                placeholder="Lọc nhanh mã hoặc tên môn..."
                className="w-full rounded-xl border border-white/10 bg-black/35 py-2 pl-8 pr-3 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[#e6c87a]/50 focus:outline-none"
              />
            </div>

            <div className="max-h-[480px] space-y-3 overflow-y-auto pr-1">
              {visibleCourses.map((course) => {
                const nodes = allGraphs[course.id]?.nodes ?? [];
                const avg = nodes.length
                  ? Math.round((nodes.reduce((s, n) => s + n.masteryScore, 0) / nodes.length) * 100)
                  : 0;
                const redNodes = nodes.filter((n) => n.heatmapColor === "red");
                const courseTasks = allSchedules.filter((s) => s.courseId === course.id);
                const courseDone = courseTasks.filter((s) => s.status === "DONE").length;
                const isActive = selectedCourseFilter === course.id;
                const daysLeft = course.examDate
                  ? Math.max(
                      0,
                      Math.ceil(
                        (new Date(course.examDate).getTime() - new Date("2026-12-05T00:00:00Z").getTime()) /
                          (1000 * 60 * 60 * 24)
                      )
                    )
                  : null;

                return (
                  <div
                    key={course.id}
                    onClick={() => setSelectedCourseFilter(isActive ? "ALL" : course.id)}
                    className={`cursor-pointer rounded-2xl border p-4 transition ${
                      isActive
                        ? "border-[#e6c87a] bg-[#e6c87a]/12 shadow-lg"
                        : "border-white/10 bg-black/25 hover:border-white/25 hover:bg-white/[0.06]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#e6c87a]">{course.code}</span>
                      {daysLeft !== null && (
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-stone-300">
                          Thi sau {daysLeft} ngày
                        </span>
                      )}
                    </div>

                    <div className="mt-1 text-sm font-bold text-stone-100">{course.title}</div>

                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-[#e6c87a]"
                        style={{ width: `${avg}%` }}
                      />
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-[11px] text-stone-400">
                      <span>Thành thạo {avg}%</span>
                      <span>
                        {courseDone}/{courseTasks.length} nhiệm vụ
                      </span>
                    </div>

                    {redNodes.length > 0 && (
                      <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 text-[11px]">
                        <span className="flex items-center gap-1 font-medium text-rose-300">
                          <Flame className="h-3.5 w-3.5" /> {redNodes.length} khái niệm cần cứu
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveCourseId(course.id);
                            highlightNodes(
                              redNodes.map((n) => n.id),
                              true
                            );
                          }}
                          className="font-semibold text-[#e6c87a] hover:underline"
                        >
                          Xem Graph →
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT (8 cols): Filter Pills + Task List + Bottom Completion Bar */}
        <div className="lg:col-span-8">
          <div className="glass-panel flex min-h-[540px] flex-col justify-between rounded-3xl p-5">
            <div>
              {/* Scalable Course Filter Dropdown (supports 15+ courses cleanly) */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
                <CourseSelectorDropdown
                  courses={courses}
                  value={selectedCourseFilter}
                  onChange={setSelectedCourseFilter}
                  allowAll
                  allLabel="Tất cả các môn"
                  countByCourse={countByCourse}
                  totalCount={allSchedules.length}
                />
                {selectedCourseFilter !== "ALL" && (
                  <button
                    onClick={() => setSelectedCourseFilter("ALL")}
                    className="text-xs font-medium text-[#e6c87a] hover:underline"
                  >
                    Hiện lại tất cả môn
                  </button>
                )}
              </div>

              {/* Tasks List */}
              <div className="mt-4 space-y-3">
                {filteredTasks.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-xs text-stone-400">
                    Chưa có nhiệm vụ nào cho bộ lọc này. Bấm &quot;Tối ưu kế hoạch cùng AI&quot; để tạo lộ trình ngay!
                  </div>
                ) : (
                  filteredTasks.map((item) => {
                    const isDone = item.status === "DONE";
                    const course = courses.find((c) => c.id === item.courseId);
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl border p-4 transition ${
                          isDone
                            ? "border-emerald-400/20 bg-emerald-950/20 opacity-70"
                            : "border-white/10 bg-black/25 hover:border-[#e6c87a]/40 hover:bg-white/[0.05]"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <button
                            onClick={() => toggleScheduleStatus(item.id)}
                            className="mt-0.5 text-stone-400 transition hover:text-emerald-300"
                            title="Đánh dấu hoàn thành"
                          >
                            {isDone ? (
                              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                            ) : (
                              <Circle className="h-5 w-5" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#e6c87a]">
                                {course?.code ?? item.courseId.toUpperCase()}
                              </span>
                              <div className="flex items-center gap-3 text-[11px] text-stone-400">
                                <span className="flex items-center gap-1">
                                  <Calendar className="h-3 w-3" /> {item.scheduledDate}
                                </span>
                                <span className="flex items-center gap-1">
                                  <Clock className="h-3 w-3" /> {item.durationMinutes} phút
                                </span>
                              </div>
                            </div>

                            <h3
                              className={`mt-1.5 text-sm font-semibold ${
                                isDone ? "text-stone-400 line-through" : "text-stone-100"
                              }`}
                            >
                              {item.title}
                            </h3>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap gap-1.5">
                                {item.conceptLabels.map((lbl, idx) => (
                                  <span
                                    key={idx}
                                    className="rounded-lg bg-white/5 px-2 py-0.5 text-[10px] font-medium text-stone-300"
                                  >
                                    {lbl}
                                  </span>
                                ))}
                              </div>

                              <button
                                onClick={() => openTaskInWorkspace(item.id, item.courseId)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#e6c87a]/20 px-3 py-1.5 text-xs font-bold text-[#f4dfa1] transition hover:bg-[#e6c87a] hover:text-[#131912]"
                              >
                                <Play className="h-3 w-3 fill-current" />
                                <span>{isDone ? "Ôn lại trong Workspace" : "Vào Workspace học"}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Bottom Completion Status Bar ("Hoàn thành ..." per Wireframe 2) */}
            <div className="mt-6 rounded-2xl border border-white/10 bg-black/35 p-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-200">
                  Trạng thái hoàn thành ({selectedCourseFilter === "ALL" ? "Tất cả các môn" : selectedCourseFilter.toUpperCase()})
                </span>
                <span className="font-mono font-bold text-[#e6c87a]">
                  {doneCount} / {totalCount} nhiệm vụ ({completionPct}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-[#e6c87a] transition-all duration-500"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
