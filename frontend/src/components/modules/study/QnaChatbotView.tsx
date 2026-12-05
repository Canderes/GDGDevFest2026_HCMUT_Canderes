"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Eye,
  FileSearch,
  ImagePlus,
  Loader2,
  Lock,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import { SocraticSnapResult } from "@/contracts/api";
import { formatApiErrorMessage, studyApi } from "@/services/api-client";
import { resizeImageForUpload } from "@/lib/image-resizer";
import { useWorkspace } from "@/store/workspace-store";
import { useIsMobile } from "@/lib/use-is-mobile";
import { SelfHealingMermaid } from "@/components/modules/chat/SelfHealingMermaid";

interface QnaMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  attachedImageName?: string;
  citations?: Array<{ file: string; page: number; snippet: string }>;
  mermaid?: { title: string; code: string };
  socraticResult?: SocraticSnapResult;
}

const STARTER_CARDS = [
  {
    title: "Chụp ảnh bài giải Toán / Lý kiểm tra lỗi sai",
    prompt: "Kiểm tra giúp mình bài giải tích phân I = ∫_0^1 x*e^(-x^2) dx trong ảnh này xem sai ở bước nào?",
    simulatePhoto: "bai_giai_tich_phan_viet_tay.jpg",
  },
  {
    title: "Kiểm tra bug hàm xoay cây AVL bằng C++",
    prompt:
      "Hàm rightRotate này của mình bị mất node sau khi xoay:\nNode* rightRotate(Node* y) { Node* x = y->left; x->right = y; return x; }",
  },
  {
    title: "Giải thích bằng sơ đồ trực quan",
    prompt: "Giải thích trực quan phép xoay kép Left-Right (LR) trong cây AVL bằng sơ đồ giúp mình",
  },
];

/**
 * TAB 6 — QnA (Gemini-style Multimodal Study Chatbot):
 * Replaces standalone Socratic Snap with a clean conversational Gemini-like interface
 * supporting photo uploads, code checks (Python-verified 3-tier Socratic hints), RAG citations & Mermaid diagrams.
 */
export function QnaChatbotView() {
  const isMobile = useIsMobile();
  const { activeCourseId, profile, updateNodeMastery, showToast } = useWorkspace();
  const [messages, setMessages] = useState<QnaMessage[]>([]);
  const [input, setInput] = useState("");
  const [attachedPhoto, setAttachedPhoto] = useState<string | null>(null);
  const [attachedPhotoFile, setAttachedPhotoFile] = useState<File | null>(null);
  const [socraticMode, setSocraticMode] = useState(true);
  const [loading, setLoading] = useState(false);
  const [revealedTiers, setRevealedTiers] = useState<Record<string, 1 | 2 | 3>>({});
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const sendPrompt = async (promptText: string, photoName?: string | null) => {
    const trimmed = promptText.trim();
    const img = photoName ?? attachedPhoto;
    const imgFile = photoName ? undefined : (attachedPhotoFile ?? undefined);
    if ((!trimmed && !img) || loading) return;

    const uMsg: QnaMessage = {
      id: `q-u-${Date.now()}`,
      role: "user",
      text: trimmed || "Hãy kiểm tra giúp mình bài làm trong ảnh đính kèm nhé.",
      attachedImageName: img ?? undefined,
    };
    const aId = `q-a-${Date.now() + 1}`;

    setMessages((prev) => [...prev, uMsg, { id: aId, role: "assistant", text: "" }]);
    setInput("");
    setAttachedPhoto(null);
    setAttachedPhotoFile(null);
    setLoading(true);

    try {
      const looksLikeVerification =
        Boolean(img) ||
        trimmed.includes("Node*") ||
        trimmed.toLowerCase().includes("kiểm tra") ||
        trimmed.toLowerCase().includes("sai ở");

      if (looksLikeVerification && socraticMode) {
        const res = await studyApi.runSocraticSnap(activeCourseId, {
          problemStatement: trimmed || "Kiểm tra bài giải viết tay trong ảnh",
          codeText: trimmed.includes("Node*") ? trimmed : undefined,
          imageFile: imgFile,
          imagePreviewName: img ?? undefined,
        });
        updateNodeMastery(activeCourseId === "mt1003" ? "m_int" : "n_avl", 0.6, 0.2);
        setRevealedTiers((prev) => ({ ...prev, [aId]: 1 }));
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aId
              ? {
                  ...m,
                  text: "Mình đã đọc bài làm của bạn và kiểm chứng tự động từng bước. Dưới đây là gợi ý theo chế độ Socratic để bạn tự phát hiện điểm cần sửa:",
                  socraticResult: res,
                }
              : m
          )
        );
      } else {
        await studyApi.streamAgentChat(
          activeCourseId,
          trimmed,
          [],
          (ev) => {
            if (ev.type === "text_delta") {
              setMessages((prev) =>
                prev.map((m) => (m.id === aId ? { ...m, text: m.text + ev.delta } : m))
              );
            } else if (ev.type === "citation") {
              setMessages((prev) =>
                prev.map((m) => (m.id === aId ? { ...m, citations: ev.items } : m))
              );
            } else if (ev.type === "error") {
              setMessages((prev) =>
                prev.map((m) => (m.id === aId ? { ...m, text: m.text || ev.message } : m))
              );
            } else if (ev.type === "ui_action" && ev.action === "RENDER_MERMAID") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === aId
                    ? {
                        ...m,
                        mermaid: {
                          title: String(ev.payload.title ?? "Sơ đồ minh họa"),
                          code: String(ev.payload.code ?? ""),
                        },
                      }
                    : m
                )
              );
            }
          },
          { channel: "qna" }
        );
      }
    } catch (err) {
      const friendly = formatApiErrorMessage(err);
      setMessages((prev) =>
        prev.map((m) => (m.id === aId && !m.text ? { ...m, text: friendly } : m))
      );
      showToast(friendly);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex h-full max-w-4xl flex-col px-3 sm:px-5 pb-5 pt-2 md:pr-20">
      {/* Main Conversation Stream or Clean Gemini-style Welcome Screen */}
      <div className="flex-1 overflow-y-auto py-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-3xl bg-gradient-to-br from-[#e6c87a] to-emerald-400 text-[#111711] shadow-xl">
              <Sparkles className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-stone-50">
              Hỏi bất cứ điều gì, {profile?.displayName?.split(" ").slice(-1)[0] ?? "bạn"}
            </h1>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-stone-400">
              Gửi ảnh chụp bài tập viết tay, dán đoạn code bị lỗi hoặc đặt câu hỏi từ slide môn học — câu trả lời luôn có trích dẫn và kiểm chứng.
            </p>

            <div className="mt-8 grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-3">
              {STARTER_CARDS.map((card, i) => (
                <button
                  key={i}
                  onClick={() => void sendPrompt(card.prompt, card.simulatePhoto ?? null)}
                  className="glass-panel glass-panel-hover flex flex-col justify-between rounded-2xl p-4 text-left"
                >
                  <span className="text-xs font-semibold leading-snug text-stone-100">{card.title}</span>
                  <span className="mt-3 text-[11px] font-medium text-[#e6c87a]">Thử ngay →</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {messages.map((msg) => {
              const tier = revealedTiers[msg.id] ?? 1;
              return (
                <div key={msg.id} className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}>
                  {msg.attachedImageName && (
                    <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-xl border border-[#e6c87a]/35 bg-[#e6c87a]/15 px-3 py-1.5 text-[11px] font-medium text-[#f4dfa1]">
                      <Camera className="h-3.5 w-3.5" />
                      <span>{msg.attachedImageName}</span>
                    </div>
                  )}

                  <div
                    className={`max-w-[88%] whitespace-pre-line rounded-3xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-[#e6c87a] font-medium text-[#131912]"
                        : "glass-panel text-stone-100"
                    }`}
                  >
                    {msg.text || <Loader2 className="h-4 w-4 animate-spin text-[#e6c87a]" />}

                    {msg.mermaid && (
                      <div className="mt-3">
                        <SelfHealingMermaid title={msg.mermaid.title} code={msg.mermaid.code} />
                      </div>
                    )}

                    {/* Embedded Socratic Verification Card inside QnA bubble */}
                    {msg.socraticResult && (
                      <div className="mt-3 space-y-3 text-xs">
                        <div className="rounded-2xl border border-white/10 bg-black/45 p-3">
                          <div className="flex items-center gap-1.5 font-mono font-semibold text-emerald-300">
                            <Terminal className="h-3.5 w-3.5" /> Kiểm chứng tự động
                          </div>
                          <p className="mt-1 font-mono text-[11px] text-stone-300">
                            {msg.socraticResult.pythonCheckSummary}
                          </p>
                        </div>

                        <div className="space-y-1">
                          {msg.socraticResult.recognizedSteps.map((step, idx) => {
                            const isErr = idx === msg.socraticResult?.firstErrorStepIndex;
                            return (
                              <div
                                key={idx}
                                className={`flex items-start gap-2 rounded-xl border px-3 py-2 ${
                                  isErr
                                    ? "border-rose-400/45 bg-rose-500/15 text-rose-100"
                                    : "border-white/10 bg-black/25 text-stone-300"
                                }`}
                              >
                                {isErr ? (
                                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                                ) : (
                                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                )}
                                <span>{step}</span>
                              </div>
                            );
                          })}
                        </div>

                        <div className="rounded-2xl border border-[#e6c87a]/35 bg-[#e6c87a]/10 p-3">
                          <div className="font-bold text-[#f4dfa1]">Gợi ý 1 (Socratic)</div>
                          <p className="mt-1 text-stone-100">{msg.socraticResult.hintLevel1Socratic}</p>
                        </div>

                        {tier >= 2 ? (
                          <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3">
                            <div className="font-bold text-amber-200">Gợi ý 2 (Chi tiết)</div>
                            <p className="mt-1 text-stone-200">{msg.socraticResult.hintLevel2Detailed}</p>
                          </div>
                        ) : (
                          <button
                            onClick={() => setRevealedTiers((prev) => ({ ...prev, [msg.id]: 2 }))}
                            className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-[#e6c87a]/35 py-2 text-[11px] font-semibold text-[#f4dfa1] hover:bg-white/5"
                          >
                            <Eye className="h-3.5 w-3.5" /> Mở Gợi ý chi tiết hơn
                          </button>
                        )}

                        {tier >= 3 ? (
                          <pre className="overflow-x-auto rounded-2xl border border-emerald-400/30 bg-black/55 p-3 font-mono text-[11px] text-emerald-300">
                            {msg.socraticResult.fullSolutionHidden}
                          </pre>
                        ) : (
                          <button
                            onClick={() => setRevealedTiers((prev) => ({ ...prev, [msg.id]: 3 }))}
                            className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-white/15 py-2 text-[11px] font-medium text-stone-400 hover:bg-white/5 hover:text-stone-200"
                          >
                            <Lock className="h-3.5 w-3.5" /> Xem lời giải đầy đủ
                          </button>
                        )}
                      </div>
                    )}

                    {msg.citations && msg.citations.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-white/10 pt-2.5">
                        {msg.citations.map((c, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 rounded-lg bg-black/30 px-2 py-1 font-mono text-[10px] text-stone-300"
                          >
                            <FileSearch className="h-3 w-3 text-[#e6c87a]" /> {c.file} (Tr. {c.page})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Gemini-style Floating Bottom Composer Bar */}
      <div className="glass-panel rounded-3xl p-3 shadow-2xl">
        {attachedPhoto && (
          <div className="mb-2 inline-flex items-center gap-2 rounded-xl border border-[#e6c87a]/35 bg-[#e6c87a]/15 px-3 py-1.5 text-xs text-[#f4dfa1]">
            <Camera className="h-3.5 w-3.5" />
            <span>{attachedPhoto}</span>
            <button
              onClick={() => {
                setAttachedPhoto(null);
                setAttachedPhotoFile(null);
              }}
              className="hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
          className="flex items-end gap-2"
        >
          <label
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-stone-300 transition hover:border-[#e6c87a]/45 hover:text-[#e6c87a]"
            title="Đính kèm ảnh chụp bài tập viết tay"
          >
            <ImagePlus className="h-4.5 w-4.5" />
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (ev) => {
                const f = ev.target.files?.[0];
                if (!f) return;
                try {
                  const resized = await resizeImageForUpload(f);
                  setAttachedPhoto(resized.file.name);
                  setAttachedPhotoFile(resized.file);
                } catch (err) {
                  showToast(formatApiErrorMessage(err));
                } finally {
                  ev.target.value = "";
                }
              }}
            />
          </label>

          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendPrompt(input);
              }
            }}
            placeholder={isMobile ? "Hỏi AI về bài học..." : "Nhập câu hỏi, dán code hoặc đính kèm ảnh chụp bài làm..."}
            className="max-h-32 flex-1 resize-none bg-transparent py-2.5 text-sm text-stone-100 placeholder:text-stone-400 focus:outline-none"
          />

          <button
            type="button"
            onClick={() => setSocraticMode((v) => !v)}
            className={`hidden shrink-0 rounded-full border px-3 py-2 text-[11px] font-semibold transition sm:block ${
              socraticMode
                ? "border-[#e6c87a]/45 bg-[#e6c87a]/15 text-[#f4dfa1]"
                : "border-white/10 bg-white/5 text-stone-400"
            }`}
            title="Chế độ Socratic gợi mở từng bước thay vì đưa thẳng đáp án"
          >
            {socraticMode ? "Gợi mở Socratic: BẬT" : "Giải nhanh"}
          </button>

          <button
            type="submit"
            disabled={loading || (!input.trim() && !attachedPhoto)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#e6c87a] text-[#131912] transition hover:brightness-110 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
