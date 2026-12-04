"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Check, ChevronDown, Search } from "lucide-react";
import { Course } from "@/contracts/api";

interface CourseSelectorDropdownProps {
  courses: Course[];
  value: string; // courseId or "ALL"
  onChange: (value: string) => void;
  allowAll?: boolean;
  allLabel?: string;
  countByCourse?: Record<string, number>;
  totalCount?: number;
  align?: "left" | "right";
}

/**
 * Scalable Searchable Course Combobox — cleanly handles 2 to 50+ subjects
 * grouped by semester with instant Vietnamese/code search (no horizontal pill wrapping!).
 */
export function CourseSelectorDropdown({
  courses,
  value,
  onChange,
  allowAll = false,
  allLabel = "Tất cả các môn",
  countByCourse,
  totalCount,
  align = "left",
}: CourseSelectorDropdownProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const selectedCourse = courses.find((c) => c.id === value);

  const filteredCourses = useMemo(() => {
    const q = search
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .toLowerCase()
      .trim();
    if (!q) return courses;
    return courses.filter((c) => {
      const hay = `${c.code} ${c.title} ${c.semester}`
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [courses, search]);

  const groupedBySemester = useMemo(() => {
    const groups = new Map<string, Course[]>();
    for (const c of filteredCourses) {
      groups.set(c.semester, [...(groups.get(c.semester) ?? []), c]);
    }
    return Array.from(groups.entries());
  }, [filteredCourses]);

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`glass-pill flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
          open ? "border-[#e6c87a]/60 text-[#f4dfa1]" : "text-stone-100 hover:border-[#e6c87a]/40"
        }`}
      >
        <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#e6c87a]" />
        <span className="max-w-[230px] truncate">
          {value === "ALL"
            ? `${allLabel}${totalCount !== undefined ? ` (${totalCount})` : ""}`
            : selectedCourse
              ? `${selectedCourse.code} • ${selectedCourse.title}`
              : "Chọn môn học"}
        </span>
        {value !== "ALL" && countByCourse && selectedCourse && countByCourse[selectedCourse.id] !== undefined && (
          <span className="rounded-full bg-[#e6c87a]/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#f4dfa1]">
            {countByCourse[selectedCourse.id]}
          </span>
        )}
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-stone-400 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          className={`glass-panel absolute top-12 z-50 w-80 overflow-hidden rounded-2xl p-2 shadow-2xl ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {/* Search Input for 15+ courses */}
          <div className="relative mb-2">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Tìm nhanh trong ${courses.length} môn (mã / tên)...`}
              className="w-full rounded-xl border border-white/10 bg-black/40 py-2 pl-8 pr-3 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[#e6c87a]/50 focus:outline-none"
            />
          </div>

          {/* Scrollable Course List */}
          <div className="max-h-72 space-y-1 overflow-y-auto pr-0.5">
            {allowAll && !search.trim() && (
              <button
                type="button"
                onClick={() => {
                  onChange("ALL");
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                  value === "ALL"
                    ? "bg-[#e6c87a]/20 font-bold text-[#f4dfa1]"
                    : "text-stone-200 hover:bg-white/10"
                }`}
              >
                <span>{allLabel}</span>
                <span className="flex items-center gap-1.5">
                  {totalCount !== undefined && (
                    <span className="font-mono text-[10px] text-stone-400">{totalCount}</span>
                  )}
                  {value === "ALL" && <Check className="h-3.5 w-3.5 text-[#e6c87a]" />}
                </span>
              </button>
            )}

            {groupedBySemester.length === 0 ? (
              <div className="py-5 text-center text-xs text-stone-500">Không tìm thấy môn học phù hợp.</div>
            ) : (
              groupedBySemester.map(([semester, list]) => (
                <div key={semester} className="pt-1">
                  <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                    Học kỳ {semester}
                  </div>
                  {list.map((c) => {
                    const active = value === c.id;
                    const count = countByCourse?.[c.id];
                    return (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => {
                          onChange(c.id);
                          setOpen(false);
                          setSearch("");
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                          active
                            ? "bg-[#e6c87a]/20 font-semibold text-[#f4dfa1]"
                            : "text-stone-200 hover:bg-white/10"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-mono text-[10px] font-bold text-[#e6c87a]">{c.code}</div>
                          <div className="truncate text-xs">{c.title}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {count !== undefined && (
                            <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-stone-300">
                              {count}
                            </span>
                          )}
                          {active && <Check className="h-3.5 w-3.5 text-[#e6c87a]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
