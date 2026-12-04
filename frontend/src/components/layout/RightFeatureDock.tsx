"use client";

import React from "react";
import {
  BookOpenCheck,
  CalendarDays,
  ClipboardCheck,
  Database,
  Flame,
  LayoutGrid,
  MessageCircleQuestion,
  Settings,
} from "lucide-react";
import { useWorkspace, WorkspaceTab } from "@/store/workspace-store";

interface DockItem {
  id: WorkspaceTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DOCK_ITEMS: DockItem[] = [
  { id: "dashboard", label: "1. Tổng quan & Lịch lớn", icon: LayoutGrid },
  { id: "plans", label: "2. Lịch & Kế hoạch (Từng môn)", icon: CalendarDays },
  { id: "workspace", label: "3. Workspace Học tập", icon: BookOpenCheck },
  { id: "exam-studio", label: "4. Set Đề Thi AI (GK / CK)", icon: ClipboardCheck },
  { id: "database", label: "5. Database & Bản đồ Tri thức", icon: Database },
  { id: "daily-review", label: "6. Ôn tập Chủ động & Huy hiệu", icon: Flame },
  { id: "qna", label: "7. QnA Trợ lý Đa phương thức", icon: MessageCircleQuestion },
  { id: "config", label: "8. Hồ sơ & Cài đặt", icon: Settings },
];

export function RightFeatureDock() {
  const { activeTab, setActiveTab } = useWorkspace();

  return (
    <aside
      aria-label="Thanh công cụ tính năng"
      className="fixed right-4 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-1.5 rounded-full glass-pill p-2 shadow-2xl"
    >
      {DOCK_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={`group relative flex h-10 w-10 items-center justify-center rounded-full transition-all ${
              active
                ? "bg-[#e6c87a] text-[#131912] shadow-md"
                : "text-stone-400 hover:bg-white/10 hover:text-stone-100"
            }`}
          >
            <Icon className="h-4 w-4" />
            <span className="pointer-events-none absolute right-12 translate-x-1 whitespace-nowrap rounded-xl border border-white/15 bg-[#0f1711]/95 px-3 py-1.5 text-xs font-medium text-stone-100 opacity-0 shadow-xl backdrop-blur-md transition-all group-hover:translate-x-0 group-hover:opacity-100">
              {item.label}
            </span>
          </button>
        );
      })}
    </aside>
  );
}
