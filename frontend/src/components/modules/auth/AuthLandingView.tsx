"use client";

import React, { useState } from "react";
import { ArrowRight, BookOpen, BrainCircuit, Calendar, Flame, Lock, Mail, Sparkles } from "lucide-react";
import { useWorkspace } from "@/store/workspace-store";

export function AuthLandingView() {
  const { login } = useWorkspace();
  const [email, setEmail] = useState("khoa.nguyen@hcmut.edu.vn");
  const [password, setPassword] = useState("••••••••••••");
  const [loading, setLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      login(email);
    }, 500);
  };

  return (
    <div className="second-brain-bg brain-grid-overlay relative flex min-h-screen w-screen items-center justify-center overflow-hidden px-4 py-10">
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
        {/* Left: Brand Storytelling & Living Second Brain Preview */}
        <div className="space-y-6 lg:col-span-7">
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
            Biến toàn bộ slide bài giảng, đề cương, lịch thi và bài tập của bạn thành một{" "}
            <strong className="text-stone-100">bộ não thứ hai</strong> biết bạn đang hổng ở đâu, nên học môn nào trước và
            đồng hành cùng bạn trong từng phiên tập trung.
          </p>

          {/* Animated Feature Preview Pills */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="glass-panel glass-panel-hover rounded-2xl p-3.5">
              <Calendar className="h-4 w-4 text-[#e6c87a]" />
              <div className="mt-2 text-xs font-bold text-stone-100">Lịch &amp; Lộ trình</div>
              <div className="mt-0.5 text-[11px] text-stone-400">Nhìn trọn học kỳ &amp; tự ưu tiên theo mốc thi</div>
            </div>
            <div className="glass-panel glass-panel-hover rounded-2xl p-3.5">
              <BrainCircuit className="h-4 w-4 text-emerald-300" />
              <div className="mt-2 text-xs font-bold text-stone-100">Bản đồ Tri thức</div>
              <div className="mt-0.5 text-[11px] text-stone-400">Tải tài liệu &amp; đề thi cập nhật trọng tâm trực tiếp</div>
            </div>
            <div className="glass-panel glass-panel-hover rounded-2xl p-3.5">
              <BookOpen className="h-4 w-4 text-orange-300" />
              <div className="mt-2 text-xs font-bold text-stone-100">Workspace AI</div>
              <div className="mt-0.5 text-[11px] text-stone-400">Bài giảng cá nhân hóa + Pomodoro + 4 câu kiểm tra</div>
            </div>
          </div>

          <div className="flex items-center gap-4 pt-1 text-xs text-stone-400">
            <span className="flex items-center gap-1.5">
              <Flame className="h-4 w-4 text-orange-400" /> Chuỗi Active Recall hàng ngày
            </span>
            <span>•</span>
            <span>Tích hợp Trợ lý AI &amp; QnA đa phương thức</span>
          </div>
        </div>

        {/* Right: Sleek Frosted Glass Login Card */}
        <div className="lg:col-span-5">
          <div className="glass-panel rounded-[28px] p-7 shadow-2xl">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#e6c87a] to-[#b59142] text-[#111711] shadow-lg">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <div className="text-lg font-bold tracking-tight text-stone-50">
                  Canderes<span className="text-[#e6c87a]">.</span>
                </div>
                <div className="text-[11px] text-stone-400">Đăng nhập vào không gian học tập</div>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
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
              <span>Tiếp tục với Google (Tài khoản Trường)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
