"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  FileSearch,
  Loader2,
  Minimize2,
  Send,
  Sparkles,
} from "lucide-react";
import { formatApiErrorMessage, studyApi } from "@/services/api-client";
import { useWorkspace } from "@/store/workspace-store";
import { HitlProposalCard, ProposalActionData } from "./HitlProposalCard";
import { SelfHealingMermaid } from "./SelfHealingMermaid";

interface ToolTrace {
  tool: string;
  label: string;
  status: "running" | "done";
  summary?: string;
}

interface ChatItem {
  id: string;
  role: "user" | "assistant";
  text: string;
  tools: ToolTrace[];
  citations: Array<{ file: string; page: number; snippet: string }>;
  mermaid?: { title: string; code: string };
  proposal?: ProposalActionData;
}

const TOOL_LABELS: Record<string, string> = {
  search_course_rag: "Tra cứu tài liệu môn học",
  highlight_graph_nodes: "Đánh dấu trên Bản đồ Tri thức",
  render_mermaid_diagram: "Vẽ sơ đồ minh họa",
  propose_flashcards: "Soạn bộ thẻ ôn tập",
  propose_schedule_plan: "Tối ưu lịch học tuần này",
};

const QUICK_PROMPTS = [
  {
    label: "Lập lịch cứu lỗ hổng",
    text: "Tuần sau mình thi giữa kỳ rồi, mình hay sai phần Cây AVL & Red-Black Tree, lên kế hoạch cứu mình với!",
  },
  {
    label: "Vẽ sơ đồ xoay AVL",
    text: "Giải thích trực quan cơ chế xoay kép Left-Right (LR) trong cây AVL bằng sơ đồ",
  },
  {
    label: "Tạo thẻ Bảng băm",
    text: "Tạo cho mình bộ flashcard ôn phần Bảng Băm & Xử lý Đụng độ",
  },
];

/**
 * Collapsible Floating AI Agent:
 * - Collapsed: Compact glowing circular orb at bottom-right corner.
 * - Expanded: Frosted dark-glass drawer overlaying smoothly without crowding the Personal Dashboard.
 */
export function AgentChatPanel() {
  const {
    activeCourseId,
    isAgentOpen,
    setIsAgentOpen,
    hasAgentNotification,
    selectedNodeId,
    highlightNodes,
    pendingChatPrompt,
    clearPendingChatPrompt,
    recordTokenCost,
  } = useWorkspace();

  const [messages, setMessages] = useState<ChatItem[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Chào bạn! Mình là **Trợ lý Second Brain** của bạn. Bạn có thể hỏi bài từ tài liệu đã tải lên, yêu cầu dựng sơ đồ trực quan, tạo thẻ ôn tập hoặc nhờ mình sắp xếp lại lịch học theo tiến độ thực tế.",
      tools: [],
      citations: [],
    },
  ]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isAgentOpen) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, statusText, isAgentOpen]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isStreaming) return;

    const userMsg: ChatItem = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
      tools: [],
      citations: [],
    };
    const assistantId = `a-${Date.now() + 1}`;
    const assistantMsg: ChatItem = {
      id: assistantId,
      role: "assistant",
      text: "",
      tools: [],
      citations: [],
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput("");
    setIsStreaming(true);
    setStatusText("Đang phân tích yêu cầu...");

    try {
      await studyApi.streamAgentChat(
        activeCourseId,
        trimmed,
        selectedNodeId ? [selectedNodeId] : [],
        (event) => {
          if (event.type === "status") {
            setStatusText("Đang tổng hợp từ Second Brain...");
          } else if (event.type === "tool_start") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      tools: [
                        ...m.tools,
                        { tool: event.tool, label: TOOL_LABELS[event.tool] ?? event.tool, status: "running" },
                      ],
                    }
                  : m
              )
            );
          } else if (event.type === "tool_result") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      tools: m.tools.map((t) =>
                        t.tool === event.tool && t.status === "running"
                          ? { ...t, status: "done", summary: event.summary }
                          : t
                      ),
                    }
                  : m
              )
            );
          } else if (event.type === "citation") {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, citations: event.items } : m))
            );
          } else if (event.type === "ui_action") {
            if (event.action === "HIGHLIGHT_GRAPH_NODES") {
              const ids = (event.payload.nodeIds as string[]) ?? [];
              highlightNodes(ids, true);
            } else if (event.action === "RENDER_MERMAID") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        mermaid: {
                          title: String(event.payload.title ?? "Sơ đồ trực quan"),
                          code: String(event.payload.code ?? ""),
                        },
                      }
                    : m
                )
              );
            } else if (event.action === "PROPOSE_SCHEDULE" || event.action === "PROPOSE_FLASHCARDS") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        proposal: {
                          action: event.action as "PROPOSE_SCHEDULE" | "PROPOSE_FLASHCARDS",
                          payload: event.payload,
                        },
                      }
                    : m
                )
              );
            }
          } else if (event.type === "text_delta") {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, text: m.text + event.delta } : m))
            );
          } else if (event.type === "error") {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, text: m.text || event.message } : m))
            );
          } else if (event.type === "done") {
            recordTokenCost(event.usage.estimatedUsd);
          }
        },
        { channel: "agent_orb" }
      );
    } catch (err) {
      const friendly = formatApiErrorMessage(err);
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId && !m.text ? { ...m, text: friendly } : m))
      );
    } finally {
      setIsStreaming(false);
      setStatusText(null);
    }
  };

  useEffect(() => {
    if (pendingChatPrompt && !isStreaming) {
      const p = pendingChatPrompt;
      clearPendingChatPrompt();
      void sendMessage(p);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingChatPrompt]);

  // COLLAPSED STATE: Sleek floating circular orb at bottom-right corner
  if (!isAgentOpen) {
    return (
      <button
        onClick={() => setIsAgentOpen(true)}
        aria-label="Mở Trợ lý AI"
        className="group fixed bottom-5 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full border border-[#e6c87a]/50 bg-gradient-to-br from-[#1d2b20] via-[#131c15] to-[#0b100c] text-[#e6c87a] shadow-[0_12px_36px_rgba(0,0,0,0.65)] backdrop-blur-xl transition-all hover:scale-105 hover:border-[#e6c87a] hover:shadow-[0_0_28px_rgba(230,200,122,0.35)]"
      >
        <Sparkles className="h-6 w-6 transition-transform group-hover:rotate-12" />
        {hasAgentNotification && (
          <span className="absolute right-0.5 top-0.5 flex h-3.5 w-3.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#e6c87a] opacity-75" />
            <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-[#e6c87a]" />
          </span>
        )}
        <span className="pointer-events-none absolute right-16 hidden whitespace-nowrap sm:inline rounded-xl border border-white/15 bg-[#0f1711]/95 px-3 py-1.5 text-xs font-medium text-stone-100 opacity-0 shadow-xl backdrop-blur-md transition group-hover:opacity-100">
          Trò chuyện với Trợ lý AI
        </span>
      </button>
    );
  }

  // EXPANDED STATE: Floating Frosted Dark-Glass Agent Drawer
  return (
    <section className="glass-panel fixed inset-x-2 bottom-2 top-16 z-40 flex flex-col overflow-hidden rounded-3xl shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:top-20 md:right-20 sm:w-[calc(100vw-6rem)] sm:max-w-[430px]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e6c87a]/20 text-[#e6c87a]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-stone-100">Trợ lý Second Brain</div>
            <div className="text-[11px] text-stone-400">Kết nối lịch học, bản đồ tri thức &amp; tài liệu</div>
          </div>
        </div>

        <button
          onClick={() => setIsAgentOpen(false)}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-stone-300 transition hover:bg-white/15 hover:text-white"
          title="Thu gọn thành biểu tượng góc phải"
        >
          <Minimize2 className="h-4 w-4" />
        </button>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}>
            {msg.tools.length > 0 && (
              <div className="mb-1.5 flex w-full flex-col gap-1">
                {msg.tools.map((t, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/25 px-2.5 py-1.5 text-[11px] text-stone-300"
                  >
                    {t.status === "running" ? (
                      <Loader2 className="h-3 w-3 animate-spin text-[#e6c87a]" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                    <span className="font-medium text-stone-200">{t.label}</span>
                  </div>
                ))}
              </div>
            )}

            {msg.mermaid && (
              <div className="w-full">
                <SelfHealingMermaid title={msg.mermaid.title} code={msg.mermaid.code} />
              </div>
            )}

            {msg.text && (
              <div
                className={`max-w-[92%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                  msg.role === "user"
                    ? "bg-[#e6c87a] font-medium text-[#131912]"
                    : "border border-white/10 bg-white/[0.06] text-stone-100"
                }`}
              >
                {msg.text}
              </div>
            )}

            {msg.citations.length > 0 && (
              <div className="mt-1.5 flex w-full flex-wrap gap-1.5">
                {msg.citations.map((c, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/30 px-2 py-1 font-mono text-[10px] text-stone-300"
                    title={c.snippet}
                  >
                    <FileSearch className="h-3 w-3 text-[#e6c87a]" />
                    {c.file} (Tr. {c.page})
                  </span>
                ))}
              </div>
            )}

            {msg.proposal && (
              <div className="w-full">
                <HitlProposalCard data={msg.proposal} />
              </div>
            )}
          </div>
        ))}

        {statusText && (
          <div className="flex items-center gap-2 text-xs text-[#e6c87a]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>{statusText}</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Quick Prompts */}
      <div className="border-t border-white/10 bg-black/20 px-3 py-2">
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q.label}
              disabled={isStreaming}
              onClick={() => void sendMessage(q.text)}
              className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-stone-300 transition hover:border-[#e6c87a]/40 hover:bg-[#e6c87a]/15 hover:text-[#f4dfa1] disabled:opacity-50"
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="flex items-center gap-2 border-t border-white/10 bg-black/30 p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Nhắn với trợ lý học tập của bạn..."
          disabled={isStreaming}
          className="flex-1 rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs text-stone-100 placeholder:text-stone-400 focus:border-[#e6c87a]/50 focus:outline-none"
        />
        <button
          type="submit"
          disabled={isStreaming || !input.trim()}
          className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#e6c87a] text-[#131912] transition hover:brightness-110 disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </section>
  );
}
