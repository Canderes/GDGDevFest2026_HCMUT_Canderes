"use client";

import React, { useEffect } from "react";
import {
  BookOpenCheck,
  CalendarDays,
  ClipboardCheck,
  Database,
  Layers,
  LayoutGrid,
  LogOut,
  MessagesSquare,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { useWorkspace, WorkspaceTab } from "@/store/workspace-store";

interface NavItem {
  id: WorkspaceTab;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}

/** All feature screens, reachable from the hamburger menu (replaces the right-side dock). */
export const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Tổng quan", hint: "Lịch lớn & việc hôm nay", icon: LayoutGrid },
  { id: "plans", label: "Lịch & Kế hoạch", hint: "Lịch học từng môn", icon: CalendarDays },
  { id: "workspace", label: "Workspace học tập", hint: "Bài giảng + Quiz 4 câu", icon: BookOpenCheck },
  { id: "exam-studio", label: "Set Đề Thi & Quiz", hint: "Đề GK/CK + Exam Journal", icon: ClipboardCheck },
  { id: "database", label: "Tài liệu & Bản đồ tri thức", hint: "Upload, Graph, Exam DNA", icon: Database },
  { id: "daily-review", label: "Flashcard", hint: "Ôn tập chủ động", icon: Layers },
  { id: "qna", label: "Hỏi đáp AI", hint: "Chat với trợ lý", icon: MessagesSquare },
  { id: "config", label: "Hồ sơ & Nhật ký", hint: "Profile, context học tập", icon: Settings },
];

interface NavDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function NavDrawer({ open, onClose }: NavDrawerProps) {
  const { activeTab, setActiveTab, profile, logout } = useWorkspace();

  // Close on Escape + lock background scroll while the drawer is open (mobile)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px] transition-opacity duration-200 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <nav
        id="app-nav-drawer"
        aria-label="Menu chức năng"
        aria-hidden={!open}
        className={`glass-panel fixed bottom-0 left-0 top-0 z-50 flex w-[min(20rem,86vw)] flex-col rounded-r-3xl shadow-2xl transition-transform duration-200 ease-out ${
          open ? "translate-x-0" : "pointer-events-none -translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#e6c87a] to-[#b59142] text-[#111711] shadow-md">
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="text-base font-bold tracking-tight text-stone-100">
              Canderes<span className="text-[#e6c87a]">.</span>
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="Đóng menu"
            className="flex h-10 w-10 items-center justify-center rounded-full text-stone-300 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {profile && (
          <div className="mx-4 mb-2 rounded-2xl border border-white/10 bg-black/25 px-3 py-2">
            <div className="truncate text-sm font-semibold text-stone-100">{profile.displayName}</div>
            <div className="truncate text-[11px] text-stone-400">{profile.major}</div>
          </div>
        )}

        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <li key={item.id}>
                <button
                  tabIndex={open ? 0 : -1}
                  onClick={() => {
                    setActiveTab(item.id);
                    onClose();
                  }}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition ${
                    active
                      ? "bg-[#e6c87a] text-[#131912] shadow-md"
                      : "text-stone-200 hover:bg-white/10"
                  }`}
                >
                  <Icon className={`h-5 w-5 shrink-0 ${active ? "" : "text-[#e6c87a]"}`} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{item.label}</span>
                    <span className={`block truncate text-[11px] ${active ? "text-[#131912]/75" : "text-stone-400"}`}>
                      {item.hint}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="border-t border-white/10 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
          <button
            tabIndex={open ? 0 : -1}
            onClick={() => {
              onClose();
              logout();
            }}
            className="flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-sm font-medium text-rose-300 hover:bg-rose-500/15"
          >
            <LogOut className="h-4 w-4" />
            Đăng xuất
          </button>
        </div>
      </nav>
    </>
  );
}
