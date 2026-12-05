"use client";

import React, { useEffect, useRef, useState } from "react";
import { Award, Flame, LogOut, Menu, Settings, Sparkles } from "lucide-react";
import { useWorkspace } from "@/store/workspace-store";
import { CourseSelectorDropdown } from "@/components/common/CourseSelectorDropdown";

// 28-day LeetCode-style streak activity dots
const STREAK_HISTORY = [
  1, 2, 1, 0, 2, 3, 2,
  1, 2, 3, 2, 1, 2, 2,
  0, 1, 2, 3, 3, 2, 2,
  2, 3, 2, 3, 3, 2, 3,
];

interface TopStatusBarProps {
  /** Opens the hamburger navigation drawer (replaces the old right-side dock). */
  onMenuClick?: () => void;
  menuOpen?: boolean;
}

export function TopStatusBar({ onMenuClick, menuOpen = false }: TopStatusBarProps = {}) {
  const {
    profile,
    courses,
    activeCourseId,
    setActiveCourseId,
    activeTab,
    setActiveTab,
    streakDays,
    dailyFocusMinutes,
    dailyRecallCompleted,
    dailyRecallGoal,
    logout,
  } = useWorkspace();

  const [streakOpen, setStreakOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setStreakOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const initials =
    profile?.displayName
      ?.split(" ")
      .slice(-2)
      .map((s) => s[0])
      .join("")
      .toUpperCase() ?? "SV";

  const showCoursePicker = activeTab === "database" || activeTab === "workspace";

  return (
    <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-2 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] sm:h-16 sm:gap-4 sm:px-6 sm:pt-2">
      {/* Left: Hamburger menu + Brand Name + Contextual Course Switcher (when inside Database / Workspace) */}
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
        {onMenuClick && (
          <button
            onClick={onMenuClick}
            aria-label="Mở menu chức năng"
            aria-expanded={menuOpen}
            aria-controls="app-nav-drawer"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-stone-200 transition hover:bg-white/10 md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}
        <button
          onClick={() => setActiveTab("dashboard")}
          className="flex items-center gap-2.5 rounded-2xl px-2 py-1 transition hover:bg-white/5"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#e6c87a] to-[#b59142] text-[#111711] shadow-md">
            <Sparkles className="h-4 w-4" />
          </div>
          <span className="hidden text-base font-bold tracking-tight text-stone-100 min-[380px]:inline">
            Canderes<span className="text-[#e6c87a]">.</span>
          </span>
        </button>

        {showCoursePicker && (
          <div className="hidden sm:block">
            <CourseSelectorDropdown
              courses={courses}
              value={activeCourseId}
              onChange={setActiveCourseId}
              align="left"
            />
          </div>
        )}
      </div>

      {/* Right: LeetCode-style Streak Pill (click to reveal mini calendar) + User Pill */}
      <div ref={popoverRef} className="relative flex items-center gap-2.5">
        {/* Streak Pill */}
        <button
          onClick={() => {
            setStreakOpen((v) => !v);
            setUserMenuOpen(false);
          }}
          className={`glass-pill flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
            streakOpen
              ? "border-orange-400/60 bg-orange-500/15 text-orange-200"
              : "text-orange-300 hover:border-orange-400/40"
          }`}
          title="Xem lịch chuỗi học (Streak)"
        >
          <Flame className="h-4 w-4 fill-orange-400 text-orange-400" />
          <span className="font-mono">{streakDays}</span>
        </button>

        {/* LeetCode-style Streak Mini Calendar Popover */}
        {streakOpen && (
          <div className="glass-panel absolute right-0 top-13 z-50 mt-2 max-md:top-full w-72 max-w-[calc(100vw-1.5rem)] rounded-3xl p-4 shadow-2xl sm:right-24">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] text-stone-400">Chuỗi học liên tục</div>
                <div className="mt-0.5 flex items-baseline gap-1.5">
                  <span className="font-mono text-2xl font-bold text-stone-50">{streakDays}</span>
                  <span className="text-xs text-stone-400">ngày</span>
                </div>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-orange-400/15 text-orange-300">
                <Flame className="h-5 w-5" />
              </span>
            </div>

            <div className="mt-3 rounded-2xl border border-white/10 bg-black/30 p-3">
              <div className="mb-2 flex items-center justify-between text-[10px] text-stone-400">
                <span>28 ngày gần nhất</span>
                <span className="text-[#e6c87a]">{dailyFocusMinutes} phút hôm nay</span>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {STREAK_HISTORY.map((lvl, idx) => (
                  <span
                    key={idx}
                    className={`h-3 w-full rounded-md ${
                      lvl === 0
                        ? "bg-white/10"
                        : lvl === 1
                          ? "bg-emerald-500/35"
                          : lvl === 2
                            ? "bg-emerald-400/70"
                            : "bg-[#e6c87a]"
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between text-[11px]">
              <span className="text-stone-400">
                Nhiệm vụ hôm nay: <b className="text-stone-100">{dailyRecallCompleted}/{dailyRecallGoal}</b>
              </span>
              <button
                onClick={() => {
                  setStreakOpen(false);
                  setActiveTab("daily-review");
                }}
                className="inline-flex items-center gap-1 font-semibold text-[#e6c87a] hover:underline"
              >
                <Award className="h-3.5 w-3.5" /> Huy hiệu →
              </button>
            </div>
          </div>
        )}

        {/* User Profile Pill */}
        <button
          onClick={() => {
            setUserMenuOpen((v) => !v);
            setStreakOpen(false);
          }}
          className="glass-pill flex items-center gap-2.5 rounded-full py-1 pl-1.5 pr-3.5 transition hover:border-[#e6c87a]/45"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e6c87a]/20 font-mono text-xs font-bold text-[#f4dfa1]">
            {initials}
          </div>
          <div className="hidden text-left sm:block">
            <div className="text-xs font-semibold leading-tight text-stone-100">
              {profile?.displayName ?? "Sinh viên"}
            </div>
            <div className="text-[10px] text-stone-400">{profile?.major?.split("(")[0].trim() ?? "Hồ sơ"}</div>
          </div>
        </button>

        {/* User Dropdown */}
        {userMenuOpen && (
          <div className="glass-panel absolute right-0 top-13 z-50 mt-2 max-md:top-full w-52 overflow-hidden rounded-2xl p-1.5 shadow-2xl">
            <button
              onClick={() => {
                setUserMenuOpen(false);
                setActiveTab("config");
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-stone-200 hover:bg-white/10"
            >
              <Settings className="h-3.5 w-3.5 text-[#e6c87a]" />
              <span>Hồ sơ &amp; Phong cách học</span>
            </button>
            <button
              onClick={() => {
                setUserMenuOpen(false);
                logout();
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/15"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Đăng xuất (Xem màn Login)</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
