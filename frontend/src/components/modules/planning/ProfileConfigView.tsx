"use client";

import React, { useEffect, useState } from "react";
import { GraduationCap, Save, Sliders } from "lucide-react";
import { LearningStyle, UserProfile } from "@/contracts/api";
import { useWorkspace } from "@/store/workspace-store";

const MAJORS = [
  "Khoa học Máy tính (CSE)",
  "Kỹ thuật Máy tính (CE)",
  "Kỹ thuật Điện - Điện tử",
  "Kỹ thuật Cơ khí - Cơ điện tử",
  "Quản lý Công nghiệp / Kinh tế",
  "Khoa học Dữ liệu & AI",
];

const STYLES: Array<{ id: LearningStyle; title: string; desc: string }> = [
  { id: "visual_examples", title: "Trực quan & Ví dụ trước", desc: "Ưu tiên sơ đồ minh họa, trực giác và ví dụ ngắn gọn." },
  { id: "formal_theory", title: "Lý thuyết & Chứng minh chặt", desc: "Ưu tiên định nghĩa hình thức và chứng minh đầy đủ." },
  { id: "practice_first", title: "Thực chiến Đề thi", desc: "Tập trung thẳng vào dạng bài hay ra thi và cách giải nhanh." },
];

export function ProfileConfigView() {
  const { profile, updateProfileState } = useWorkspace();
  const [form, setForm] = useState<UserProfile | null>(profile);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  if (!form) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfileState(form);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto h-full max-w-3xl overflow-y-auto px-5 pb-12 pt-3 pr-20">
      <form onSubmit={handleSave} className="glass-panel space-y-5 rounded-3xl p-6">
        <div className="flex items-center gap-3 border-b border-white/10 pb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#e6c87a]/15 text-[#e6c87a]">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-stone-100">Hồ sơ Học tập &amp; Chuyên ngành</h2>
            <p className="text-xs text-stone-400">
              Second Brain dựa vào hồ sơ này để điều chỉnh cách giải thích, ví dụ và lộ trình riêng cho bạn
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-300">Họ tên</label>
            <input
              type="text"
              value={form.displayName}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              className="w-full rounded-2xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-xs text-stone-100 focus:border-[#e6c87a]/50 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-stone-300">Chuyên ngành</label>
            <select
              value={form.major}
              onChange={(e) => setForm({ ...form, major: e.target.value })}
              className="w-full rounded-2xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-xs text-stone-100 focus:border-[#e6c87a]/50 focus:outline-none"
            >
              {MAJORS.map((m) => (
                <option key={m} value={m} className="bg-[#121914] text-stone-100">
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-stone-300">Sinh viên năm</label>
            <input
              type="number"
              min={1}
              max={6}
              value={form.academicYear}
              onChange={(e) => setForm({ ...form, academicYear: Number(e.target.value) })}
              className="w-full rounded-2xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-xs text-stone-100 focus:border-[#e6c87a]/50 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-stone-300">Mục tiêu GPA (thang 4.0)</label>
            <input
              type="number"
              step={0.1}
              min={2.0}
              max={4.0}
              value={form.targetGpa}
              onChange={(e) => setForm({ ...form, targetGpa: Number(e.target.value) })}
              className="w-full rounded-2xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-xs text-stone-100 focus:border-[#e6c87a]/50 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-stone-200">
            <Sliders className="h-3.5 w-3.5 text-[#e6c87a]" /> Phong cách tiếp thu ưu tiên
          </label>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {STYLES.map((st) => {
              const active = form.learningStyle === st.id;
              return (
                <button
                  type="button"
                  key={st.id}
                  onClick={() => setForm({ ...form, learningStyle: st.id })}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    active
                      ? "border-[#e6c87a] bg-[#e6c87a]/15"
                      : "border-white/10 bg-black/25 hover:border-white/25"
                  }`}
                >
                  <div className="text-xs font-bold text-stone-100">{st.title}</div>
                  <div className="mt-1 text-[11px] leading-snug text-stone-400">{st.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-white/10 bg-black/25 p-4">
          <div className="text-xs font-semibold text-stone-200">Ghi chú học tập cá nhân</div>
          <textarea
            rows={3}
            value={form.semanticContext.studyNotes}
            onChange={(e) =>
              setForm({
                ...form,
                semanticContext: { ...form.semanticContext, studyNotes: e.target.value },
              })
            }
            className="w-full rounded-2xl border border-white/10 bg-black/35 p-3 text-xs text-stone-200 focus:border-[#e6c87a]/50 focus:outline-none"
          />
          <div className="flex flex-wrap gap-1.5">
            {form.semanticContext.recurringWeaknesses.map((w, i) => (
              <span key={i} className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-200">
                Đang lưu ý: {w}
              </span>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-2 rounded-2xl bg-[#e6c87a] px-5 py-2.5 text-xs font-bold text-[#131912] transition hover:brightness-110 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? "Đang lưu..." : "Lưu Hồ sơ"}</span>
        </button>
      </form>
    </div>
  );
}
