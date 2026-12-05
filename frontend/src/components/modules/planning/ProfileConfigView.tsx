"use client";

import React, { useEffect, useMemo, useState } from "react";
import { BookMarked, GraduationCap, Save, Sparkles, TrendingUp } from "lucide-react";
import { JournalEntryType, UserProfile } from "@/contracts/api";
import { useWorkspace } from "@/store/workspace-store";

const MAJORS = [
  "Khoa học Máy tính (CSE)",
  "Kỹ thuật Máy tính (CE)",
  "Kỹ thuật Điện - Điện tử",
  "Kỹ thuật Cơ khí - Cơ điện tử",
  "Quản lý Công nghiệp / Kinh tế",
  "Khoa học Dữ liệu & AI",
];

const JOURNAL_TYPE_LABEL: Record<JournalEntryType, { label: string; cls: string }> = {
  onboarding_baseline: { label: "Khởi tạo hồ sơ", cls: "bg-[#e6c87a]/20 text-[#f4dfa1]" },
  exam_reflection: { label: "Tự động • Giải đề", cls: "bg-emerald-500/20 text-emerald-200" },
  study_reflection: { label: "Tự động • Bài học", cls: "bg-sky-500/20 text-sky-200" },
  milestone: { label: "Tự động • Cột mốc", cls: "bg-purple-500/20 text-purple-200" },
};

export function ProfileConfigView() {
  const { profile, updateProfileState, journals, courses } = useWorkspace();
  const [form, setForm] = useState<UserProfile | null>(profile);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  const stats = useMemo(() => {
    const examEntries = journals
      .filter((j) => j.entryType === "exam_reflection" && typeof j.scoreSnapshot === "number")
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const latest = examEntries.length ? examEntries[examEntries.length - 1].scoreSnapshot ?? null : null;
    const prev = examEntries.length >= 2 ? examEntries[examEntries.length - 2].scoreSnapshot ?? null : null;
    const delta = latest !== null && prev !== null ? Number((latest - prev).toFixed(1)) : null;
    return {
      totalEntries: journals.length,
      examCount: examEntries.length,
      latest,
      delta,
    };
  }, [journals]);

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
    <div className="mx-auto h-full max-w-5xl overflow-y-auto px-3 sm:px-5 pb-16 pt-3 md:pr-20">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT (6 cols): General Context (No rigid style tags!) */}
        <form onSubmit={handleSave} className="glass-panel space-y-5 rounded-3xl p-6 lg:col-span-6">
          <div className="flex items-center gap-3 border-b border-white/10 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#e6c87a]/15 text-[#e6c87a]">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-100">Hồ sơ &amp; Ngữ cảnh Chung</h2>
              <p className="text-xs text-stone-400">
                Second Brain hiểu bạn qua mục tiêu thực tế và nhật ký tiến bộ tự động — không dùng tag phong cách cứng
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

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-stone-200">
              Bối cảnh &amp; Mục tiêu học kỳ (Context chung cho AI)
            </label>
            <textarea
              rows={4}
              placeholder="Mô tả hoàn cảnh học tập, môn ưu tiên, quỹ thời gian rảnh trong ngày..."
              value={form.backgroundSummary ?? ""}
              onChange={(e) => setForm({ ...form, backgroundSummary: e.target.value })}
              className="w-full rounded-2xl border border-white/10 bg-black/35 p-3 text-xs leading-relaxed text-stone-200 placeholder:text-stone-500 focus:border-[#e6c87a]/50 focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-stone-200">Ghi chú bổ sung cho trợ lý</label>
            <textarea
              rows={2}
              value={form.semanticContext.studyNotes ?? ""}
              onChange={(e) =>
                setForm({
                  ...form,
                  semanticContext: { ...form.semanticContext, studyNotes: e.target.value },
                })
              }
              className="w-full rounded-2xl border border-white/10 bg-black/35 p-3 text-xs text-stone-200 focus:border-[#e6c87a]/50 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 rounded-2xl bg-[#e6c87a] px-5 py-2.5 text-xs font-bold text-[#131912] transition hover:brightness-110 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Đang lưu..." : "Lưu Hồ sơ & Context"}</span>
          </button>
        </form>

        {/* RIGHT (6 cols): Fully Automatic Learning & Progress Journal */}
        <div className="glass-panel flex flex-col rounded-3xl p-6 lg:col-span-6">
          <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300">
                <BookMarked className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-stone-100">Nhật ký Học tập Tự động</h2>
                <p className="text-xs text-stone-400">
                  Tự động ghi nhận sau mỗi phiên học, quiz Workspace &amp; bài giải đề — không cần viết tay
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
              <Sparkles className="h-3 w-3" /> Auto-Sync
            </span>
          </div>

          {/* Automatic Progress KPI Strip */}
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3 text-center">
              <div className="text-[10px] text-stone-400">Mốc đã ghi</div>
              <div className="mt-0.5 font-mono text-base font-bold text-stone-100">{stats.totalEntries}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3 text-center">
              <div className="text-[10px] text-stone-400">Đề đã giải</div>
              <div className="mt-0.5 font-mono text-base font-bold text-[#e6c87a]">{stats.examCount}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3 text-center">
              <div className="text-[10px] text-stone-400">Xu hướng điểm</div>
              <div
                className={`mt-0.5 flex items-center justify-center gap-1 font-mono text-sm font-bold ${
                  stats.delta !== null && stats.delta >= 0 ? "text-emerald-300" : "text-stone-200"
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" />
                <span>
                  {stats.delta !== null
                    ? stats.delta >= 0
                      ? `+${stats.delta}`
                      : `${stats.delta}`
                    : stats.latest !== null
                      ? `${stats.latest}/10`
                      : "—"}
                </span>
              </div>
            </div>
          </div>

          {/* Auto-Generated Journal History Timeline */}
          <div className="mt-4 max-h-[430px] flex-1 space-y-2.5 overflow-y-auto pr-1">
            {journals.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-stone-500">
                Hệ thống sẽ tự động tạo dòng nhật ký đầu tiên khi bạn hoàn thành bài học hoặc giải đề thi.
              </div>
            ) : (
              journals.map((item) => {
                const badge = JOURNAL_TYPE_LABEL[item.entryType];
                const course = courses.find((c) => c.id === item.courseId);
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-white/10 bg-black/25 p-3.5 transition hover:border-white/20"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                        {course && (
                          <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-stone-300">
                            {course.code}
                          </span>
                        )}
                        {typeof item.scoreSnapshot === "number" && (
                          <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                            Điểm: {item.scoreSnapshot}/10
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-stone-500">
                        {new Date(item.createdAt).toLocaleDateString("vi-VN")}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-xs font-bold text-stone-100">{item.title}</h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-stone-300">{item.contentMd}</p>
                    {item.mistakeTags.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {item.mistakeTags.map((tag, idx) => (
                          <span
                            key={idx}
                            className="rounded-md bg-rose-500/15 px-2 py-0.5 text-[10px] font-medium text-rose-200"
                          >
                            Cần củng cố: {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
