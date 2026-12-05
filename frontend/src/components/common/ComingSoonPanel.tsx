"use client";

import React from "react";
import { Hammer } from "lucide-react";

interface ComingSoonPanelProps {
  title: string;
  description?: string;
}

/** Mobile placeholder for screens that are still being built for small screens. */
export function ComingSoonPanel({ title, description }: ComingSoonPanelProps) {
  return (
    <div className="flex h-full items-center justify-center px-5 pb-16">
      <div className="glass-panel w-full max-w-sm rounded-3xl p-6 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e6c87a]/15 text-[#e6c87a]">
          <Hammer className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-stone-50">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-stone-300">
          {description ?? "Phần mềm đang phát triển thêm tính năng này cho điện thoại. Bạn có thể dùng đầy đủ trên máy tính."}
        </p>
        <span className="mt-4 inline-flex rounded-full border border-[#e6c87a]/30 bg-[#e6c87a]/10 px-3 py-1 text-[11px] font-semibold text-[#f4dfa1]">
          Đang phát triển
        </span>
      </div>
    </div>
  );
}
