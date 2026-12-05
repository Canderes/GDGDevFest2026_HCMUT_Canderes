"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  BookMarked,
  BrainCircuit,
  Calendar,
  Lock,
  Mail,
  Sparkles,
  User,
  UserPlus,
} from "lucide-react";
import { useWorkspace } from "@/store/workspace-store";

const MAJORS = [
  "Khoa học Máy tính (CSE)",
  "Kỹ thuật Máy tính (CE)",
  "Kỹ thuật Điện - Điện tử",
  "Kỹ thuật Cơ khí - Cơ điện tử",
  "Quản lý Công nghiệp / Kinh tế",
  "Khoa học Dữ liệu & AI",
];

export function AuthLandingView() {
  const { login, registerAccount } = useWorkspace();
  const [mode, setMode] = useState<"login" | "register">("login");

  // Login fields
  const [email, setEmail] = useState("khoa.nguyen@hcmut.edu.vn");
  const [password, setPassword] = useState("••••••••••••");

  // Initial Registration + General Context + Journal fields
  const [displayName, setDisplayName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [major, setMajor] = useState(MAJORS[0]);
  const [academicYear, setAcademicYear] = useState(2);
  const [targetGpa, setTargetGpa] = useState(3.6);
  const [backgroundSummary, setBackgroundSummary] = useState("");
  const [initialJournalNote, setInitialJournalNote] = useState("");

  const [loading, setLoading] = useState(false);

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      login(email);
    }, 350);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await registerAccount({
        email: regEmail.trim(),
        password: regPassword,
        displayName: displayName.trim() || regEmail.split("@")[0],
        major,
        academicYear,
        targetGpa,
        backgroundSummary:
          backgroundSummary.trim() ||
          `Sinh viên năm ${academicYear} ngành ${major}, mục tiêu GPA ${targetGpa.toFixed(1)}.`,
        initialJournalNote: initialJournalNote.trim() || undefined,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="second-brain-bg brain-grid-overlay relative flex min-h-screen w-screen items-center justify-center overflow-y-auto px-4 py-10">
      {/* Animated Floating Ambient Orbs */}
      <div className="pointer-events-none absolute -left-24 top-16 h-80 w-80 animate-pulse rounded-full bg-emerald-500/20 blur-[110px]" />
      <div className="pointer-events-none absolute -right-24 bottom-12 h-96 w-96 animate-pulse rounded-full bg-[#e6c87a]/20 blur-[120px]" />
      <div className="pointer-events-none absolute left-1/2 top-1/3 h-64 w-64 -translate-x-1/2 rounded-full bg-teal-400/10 blur-[100px]" />

      {/* Decorative Neural Nodes SVG */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g stroke="rgba(230,200,122,0.35)" strokeWidth="1" fill="none">
          <line x1="12%" y1="22%" x2="28%" y2="38%" />
          <line x1="28%" y1="38%" x2="18%" y2="68%" />
          <line x1="82%" y1="18%" x2="72%" y2="44%" />
          <line x1="72%" y1="44%" x2="88%" y2="72%" />
        </g>
        <g fill="#e6c87a">
          <circle cx="12%" cy="22%" r="3" />
          <circle cx="28%" cy="38%" r="4" />
          <circle cx="18%" cy="68%" r="2.5" />
          <circle cx="82%" cy="18%" r="3" />
          <circle cx="72%" cy="44%" r="4" />
          <circle cx="88%" cy="72%" r="2.5" />
        </g>
      </svg>

      <div className="relative z-10 grid w-full max-w-5xl grid-cols-1 items-center gap-10 lg:grid-cols-12">
        {/* Left: Brand Storytelling */}
        <div className="space-y-6 lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#e6c87a]/30 bg-[#e6c87a]/10 px-3.5 py-1.5 text-xs font-semibold text-[#f4dfa1] backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Personal Second Brain cho Sinh viên Việt Nam</span>
          </div>

          <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-stone-50 sm:text-5xl">
            Học tập có định hướng,{" "}
            <span className="bg-gradient-to-r from-[#f4dfa1] via-[#e6c87a] to-emerald-300 bg-clip-text text-transparent">
              không còn ôn thi mù mờ.
            </span>
          </h1>

          <p className="max-w-xl text-sm leading-relaxed text-stone-300">
            Biến toàn bộ slide bài giảng, đề cương, lịch học và nhật ký giải đề thành một{" "}
            <strong className="text-stone-100">bộ não thứ hai</strong> hiểu bối cảnh học tập của bạn, tự ưu tiên môn
            cần học trước và theo dõi sự tiến bộ qua từng cột mốc.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="glass-panel glass-panel-hover rounded-2xl p-3.5">
              <Calendar className="h-4 w-4 text-[#e6c87a]" />
              <div className="mt-2 text-xs font-bold text-stone-100">Lịch Chủ động</div>
              <div className="mt-0.5 text-[11px] text-stone-400">Tạo lịch cục bộ độc lập &amp; đồng bộ Google Calendar</div>
            </div>
            <div className="glass-panel glass-panel-hover rounded-2xl p-3.5">
              <BrainCircuit className="h-4 w-4 text-emerald-300" />
              <div className="mt-2 text-xs font-bold text-stone-100">Bản đồ Tri thức</div>
              <div className="mt-0.5 text-[11px] text-stone-400">Tải folder bài giảng &amp; đề thi cập nhật trọng tâm</div>
            </div>
            <div className="glass-panel glass-panel-hover rounded-2xl p-3.5">
              <BookOpen className="h-4 w-4 text-orange-300" />
              <div className="mt-2 text-xs font-bold text-stone-100">Luyện Đề &amp; Journal</div>
              <div className="mt-0.5 text-[11px] text-stone-400">Workspace AI + Set đề thi &amp; nhật ký theo dõi tiến bộ</div>
            </div>
          </div>

          <div className="flex items-center gap-4 pt-1 text-xs text-stone-400">
            <span className="flex items-center gap-1.5">
              <BookMarked className="h-4 w-4 text-[#e6c87a]" /> Nhật ký cá nhân giúp AI hiểu sâu bạn hơn
            </span>
          </div>
        </div>

        {/* Right: Frosted Glass Login / Initial Registration Card */}
        <div className="lg:col-span-6">
          <div className="glass-panel rounded-[28px] p-6 shadow-2xl sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#e6c87a] to-[#b59142] text-[#111711] shadow-lg">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-lg font-bold tracking-tight text-stone-50">
                    Canderes<span className="text-[#e6c87a]">.</span>
                  </div>
                  <div className="text-[11px] text-stone-400">
                    {mode === "login"
                      ? "Đăng nhập vào không gian học tập"
                      : "Đăng ký ban đầu & tạo ngữ cảnh cho Second Brain"}
                  </div>
                </div>
              </div>
            </div>

            {/* Mode Switcher: Login vs Initial Registration */}
            <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-black/35 p-1">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`rounded-xl py-2 text-xs font-bold transition ${
                  mode === "login"
                    ? "bg-[#e6c87a] text-[#131912] shadow"
                    : "text-stone-400 hover:text-stone-100"
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => setMode("register")}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                  mode === "register"
                    ? "bg-[#e6c87a] text-[#131912] shadow"
                    : "text-stone-400 hover:text-stone-100"
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Đăng ký ban đầu</span>
              </button>
            </div>

            {mode === "login" ? (
              <>
                <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-stone-300">Email sinh viên</label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-2xl border border-white/10 bg-black/35 py-3 pl-10 pr-3.5 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[#e6c87a]/55 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-stone-300">Mật khẩu</label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" />
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-2xl border border-white/10 bg-black/35 py-3 pl-10 pr-3.5 text-xs text-stone-100 focus:border-[#e6c87a]/55 focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#e6c87a] to-[#d6b35c] py-3 text-xs font-bold text-[#131912] shadow-lg transition hover:brightness-110 disabled:opacity-60"
                  >
                    <span>{loading ? "Đang mở Second Brain..." : "Vào Không gian Học tập"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                <div className="my-5 flex items-center gap-3 text-[11px] text-stone-500">
                  <span className="h-px flex-1 bg-white/10" />
                  <span>hoặc tiếp tục nhanh</span>
                  <span className="h-px flex-1 bg-white/10" />
                </div>

                <button
                  type="button"
                  onClick={() => login("khoa.nguyen@hcmut.edu.vn")}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.05] py-2.5 text-xs font-semibold text-stone-100 transition hover:border-[#e6c87a]/40 hover:bg-white/10"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-slate-900">
                    G
                  </span>
                  <span>Tiếp tục với tài khoản mẫu (Demo)</span>
                </button>
              </>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-stone-300">Họ tên</label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-500" />
                      <input
                        type="text"
                        required
                        placeholder="VD: Trần Gia Huy"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full rounded-xl border border-white/10 bg-black/35 py-2.5 pl-9 pr-3 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[#e6c87a]/55 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-stone-300">Email sinh viên</label>
                    <input
                      type="email"
                      required
                      placeholder="ban@hcmut.edu.vn"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2.5 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[#e6c87a]/55 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-1">
                    <label className="mb-1 block text-[11px] font-medium text-stone-300">Mật khẩu</label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      placeholder="Tối thiểu 4 ký tự"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2.5 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[#e6c87a]/55 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-stone-300">Năm học</label>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={academicYear}
                      onChange={(e) => setAcademicYear(Number(e.target.value))}
                      className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2.5 text-xs text-stone-100 focus:border-[#e6c87a]/55 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-stone-300">Mục tiêu GPA</label>
                    <input
                      type="number"
                      step={0.1}
                      min={2.0}
                      max={4.0}
                      value={targetGpa}
                      onChange={(e) => setTargetGpa(Number(e.target.value))}
                      className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2.5 text-xs text-stone-100 focus:border-[#e6c87a]/55 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-stone-300">Chuyên ngành</label>
                  <select
                    value={major}
                    onChange={(e) => setMajor(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2.5 text-xs text-stone-100 focus:border-[#e6c87a]/55 focus:outline-none"
                  >
                    {MAJORS.map((m) => (
                      <option key={m} value={m} className="bg-[#121914] text-stone-100">
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-stone-300">
                    Ngữ cảnh chung của bạn (Mục tiêu kỳ này, khung giờ học, môn ưu tiên)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="VD: Mình học năm 2 KHMT, muốn tập trung kéo điểm CO2003 và giữ thói quen tự học buổi tối..."
                    value={backgroundSummary}
                    onChange={(e) => setBackgroundSummary(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/35 p-2.5 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[#e6c87a]/55 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#f4dfa1]">
                    Nhật ký đầu tiên (Tùy chọn — giúp AI hiểu rõ bạn hơn ngay từ ngày đầu)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="VD: Mình hay bị mất tập trung khi học lý thuyết dài, muốn theo dõi tiến độ qua từng lần làm đề..."
                    value={initialJournalNote}
                    onChange={(e) => setInitialJournalNote(e.target.value)}
                    className="w-full rounded-xl border border-[#e6c87a]/25 bg-black/35 p-2.5 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[#e6c87a]/55 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#e6c87a] to-[#d6b35c] py-3 text-xs font-bold text-[#131912] shadow-lg transition hover:brightness-110 disabled:opacity-60"
                >
                  <span>{loading ? "Đang tạo không gian cá nhân..." : "Hoàn tất Đăng ký & Bắt đầu"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
