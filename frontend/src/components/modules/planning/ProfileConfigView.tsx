"use client";

import React, { useEffect, useState } from "react";
import { BookMarked, GraduationCap, Plus, Save, Trash2 } from "lucide-react";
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
  onboarding_baseline: { label: "Mục tiêu ban đầu", cls: "bg-[#e6c87a]/20 text-[#f4dfa1]" },
  exam_reflection: { label: "Nhật ký Giải đề", cls: "bg-emerald-500/20 text-emerald-200" },
  study_reflection: { label: "Nhật ký Học tập", cls: "bg-sky-500/20 text-sky-200" },
  milestone: { label: "Cột mốc tiến bộ", cls: "bg-purple-500/20 text-purple-200" },
};

export function ProfileConfigView() {
  const { profile, updateProfileState, journals, addJournalEntry, deleteJournalEntry, courses } = useWorkspace();
  const [form, setForm] = useState<UserProfile | null>(profile);
  const [saving, setSaving] = useState(false);

  // New Journal Entry Form
  const [journalTitle, setJournalTitle] = useState("");
  const [journalContent, setJournalContent] = useState("");
  const [journalType, setJournalType] = useState<JournalEntryType>("study_reflection");
  const [journalCourseId, setJournalCourseId] = useState<string>("");
  const [addingJournal, setAddingJournal] = useState(false);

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

  const handleAddJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!journalTitle.trim() || !journalContent.trim()) return;
    setAddingJournal(true);
    try {
      await addJournalEntry({
        courseId: journalCourseId || null,
        entryType: journalType,
        title: journalTitle.trim(),
        contentMd: journalContent.trim(),
      });
      setJournalTitle("");
      setJournalContent("");
    } finally {
      setAddingJournal(false);
    }
  };

  return (
    <div className="mx-auto h-full max-w-5xl overflow-y-auto px-5 pb-16 pt-3 pr-20">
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
                Second Brain hiểu bạn qua mục tiêu thực tế và nhật ký học tập — không cần gán tag phong cách cứng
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

        {/* RIGHT (6 cols): User Learning Journal (Helps Second Brain understand the student over time) */}
        <div className="glass-panel flex flex-col rounded-3xl p-6 lg:col-span-6">
          <div className="flex items-center gap-3 border-b border-white/10 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300">
              <BookMarked className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-100">Nhật ký Học tập (Learning Journal)</h2>
              <p className="text-xs text-stone-400">
                Ghi lại cảm nhận, điểm vướng mắc &amp; tiến bộ để Second Brain ngày càng hiểu bạn hơn
              </p>
            </div>
          </div>

          {/* Quick Journal Composer */}
          <form onSubmit={handleAddJournal} className="mt-4 space-y-2.5 rounded-2xl border border-white/10 bg-black/25 p-3.5">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select
                value={journalType}
                onChange={(e) => setJournalType(e.target.value as JournalEntryType)}
                className="rounded-xl border border-white/10 bg-black/40 px-2.5 py-2 text-[11px] text-stone-200 focus:border-[#e6c87a]/50 focus:outline-none"
              >
                <option value="study_reflection" className="bg-[#121914]">Nhật ký Học tập</option>
                <option value="milestone" className="bg-[#121914]">Cột mốc tiến bộ</option>
                <option value="onboarding_baseline" className="bg-[#121914]">Mục tiêu cá nhân</option>
              </select>
              <select
                value={journalCourseId}
                onChange={(e) => setJournalCourseId(e.target.value)}
                className="rounded-xl border border-white/10 bg-black/40 px-2.5 py-2 text-[11px] text-stone-200 focus:border-[#e6c87a]/50 focus:outline-none"
              >
                <option value="" className="bg-[#121914]">Chung toàn học kỳ</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id} className="bg-[#121914]">
                    {c.code} — {c.title}
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              required
              placeholder="Tiêu đề ngắn (VD: Đã thông suốt phép quay cây AVL hôm nay)..."
              value={journalTitle}
              onChange={(e) => setJournalTitle(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[#e6c87a]/50 focus:outline-none"
            />
            <textarea
              rows={2}
              required
              placeholder="Bạn thấy mình tiến bộ ở đâu, còn kẹt phần nào hay muốn AI điều chỉnh gì..."
              value={journalContent}
              onChange={(e) => setJournalContent(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-black/40 p-2.5 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[#e6c87a]/50 focus:outline-none"
            />
            <button
              type="submit"
              disabled={addingJournal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#e6c87a]/20 px-3.5 py-2 text-xs font-bold text-[#f4dfa1] transition hover:bg-[#e6c87a] hover:text-[#131912]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{addingJournal ? "Đang lưu..." : "Ghi vào Nhật ký"}</span>
            </button>
          </form>

          {/* Journal History Timeline */}
          <div className="mt-4 max-h-[380px] flex-1 space-y-2.5 overflow-y-auto pr-1">
            {journals.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-stone-500">
                Chưa có dòng nhật ký nào. Hãy viết ghi chú đầu tiên ở trên!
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
                    <div className="flex items-start justify-between gap-2">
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
                      <button
                        type="button"
                        onClick={() => deleteJournalEntry(item.id)}
                        title="Xóa mục nhật ký"
                        className="text-stone-500 transition hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <h3 className="mt-1.5 text-xs font-bold text-stone-100">{item.title}</h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-stone-300">{item.contentMd}</p>
                    <div className="mt-2 text-[10px] text-stone-500">
                      {new Date(item.createdAt).toLocaleDateString("vi-VN")}
                    </div>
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
