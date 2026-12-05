"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  Controls,
  Edge,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileText,
  Flame,
  FolderUp,
  Layers,
  Loader2,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { BatchRejectedItem, DocType, SearchChunk } from "@/contracts/api";
import {
  MAX_BATCH_UPLOAD_FILES,
  UploadFileInput,
  formatApiErrorMessage,
  studyApi,
} from "@/services/api-client";
import {
  INGESTION_STAGE_META,
  formatRejectedCodeLabel,
  hasActiveIngestion,
  isDocumentInProgress,
} from "@/lib/live-helpers";
import { useWorkspace } from "@/store/workspace-store";
import { ConceptFlowNode, ConceptNodeCard } from "./ConceptNodeCard";

const nodeTypes = { conceptNode: ConceptNodeCard };

const DOC_TYPE_META: Record<DocType, { label: string; cls: string }> = {
  slides: { label: "Bài giảng", cls: "bg-sky-400/15 text-sky-200" },
  curr: { label: "Đề cương", cls: "bg-violet-400/15 text-violet-200" },
  exam: { label: "Đề thi", cls: "bg-orange-400/20 text-orange-200" },
};

/**
 * Automatic document classifier (used for both individual uploads and full Folder uploads):
 * Detects whether a file is an Exam, Curriculum/Syllabus, or Lecture Slides automatically.
 */
function autoDetectDocType(filename: string): DocType {
  const norm = filename
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase();

  if (/(exam|dethi|de_thi|de-thi|giuaky|cuoiky|midterm|final|kiemtra|quiz|test|_gk|_ck)/.test(norm)) {
    return "exam";
  }
  if (/(decuong|de_cuong|syllabus|curriculum|curr|outline|chuongtrinh)/.test(norm)) {
    return "curr";
  }
  return "slides";
}

function DatabaseGraphInner() {
  const {
    activeCourseId,
    documents,
    graph,
    examDna,
    highlightedNodeIds,
    selectedNodeId,
    setSelectedNodeId,
    uploadCourseDocumentBatch,
    retryCourseDocument,
    highlightNodes,
    triggerChatPrompt,
    setActiveTab,
    showToast,
  } = useWorkspace();
  const { fitView } = useReactFlow();

  const [drawerOpen, setDrawerOpen] = useState(true);
  const [drawerTab, setDrawerTab] = useState<"upload" | "search" | "exam">("upload");
  const [uploading, setUploading] = useState(false);
  const [retryingDocId, setRetryingDocId] = useState<string | null>(null);
  const [batchSummary, setBatchSummary] = useState<Array<{ name: string; detected: DocType; deduplicated?: boolean }> | null>(null);
  const [rejectedBatchItems, setRejectedBatchItems] = useState<BatchRejectedItem[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchChunk[]>([]);
  const [searching, setSearching] = useState(false);
  const folderInputRef = useRef<HTMLInputElement>(null);

  // Set non-standard webkitdirectory attribute cleanly for full-folder upload support
  useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.setAttribute("webkitdirectory", "");
      folderInputRef.current.setAttribute("directory", "");
    }
  }, [drawerOpen, drawerTab]);

  const flowNodes: ConceptFlowNode[] = useMemo(() => {
    if (!graph) return [];
    return graph.nodes.map((concept) => ({
      id: concept.id,
      type: "conceptNode",
      position: concept.position,
      data: {
        concept,
        isHighlighted: highlightedNodeIds.includes(concept.id),
        isSelected: selectedNodeId === concept.id,
      },
    }));
  }, [graph, highlightedNodeIds, selectedNodeId]);

  const flowEdges: Edge[] = useMemo(() => {
    if (!graph) return [];
    return graph.edges.map((e) => {
      const isPrereq = e.edgeType === "PREREQUISITE";
      const touchesHighlight =
        highlightedNodeIds.includes(e.sourceNodeId) && highlightedNodeIds.includes(e.targetNodeId);
      return {
        id: e.id,
        source: e.sourceNodeId,
        target: e.targetNodeId,
        label: isPrereq ? "tiên quyết" : "liên quan",
        animated: isPrereq || touchesHighlight,
        style: {
          stroke: touchesHighlight ? "#e6c87a" : isPrereq ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.16)",
          strokeWidth: touchesHighlight ? 2.6 : 1.5,
          strokeDasharray: isPrereq ? undefined : "5 4",
        },
        labelStyle: { fontSize: 10, fill: "#a8a29e", fontWeight: 600 },
        labelBgStyle: { fill: "rgba(12, 18, 14, 0.85)", fillOpacity: 0.9 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: touchesHighlight ? "#e6c87a" : "rgba(255,255,255,0.45)",
        },
      };
    });
  }, [graph, highlightedNodeIds]);

  useEffect(() => {
    if (highlightedNodeIds.length > 0) {
      fitView({ nodes: highlightedNodeIds.map((id) => ({ id })), padding: 0.35, duration: 600 });
    } else if (flowNodes.length > 0) {
      fitView({ padding: 0.25, duration: 400 });
    }
  }, [highlightedNodeIds, fitView, flowNodes.length]);

  const selectedConcept = graph?.nodes.find((n) => n.id === selectedNodeId) ?? null;

  const prerequisiteNodes = useMemo(() => {
    if (!graph || !selectedConcept) return [];
    const parentIds = graph.edges
      .filter((e) => e.targetNodeId === selectedConcept.id && e.edgeType === "PREREQUISITE")
      .map((e) => e.sourceNodeId);
    return graph.nodes.filter((n) => parentIds.includes(n.id));
  }, [graph, selectedConcept]);

  const ingestFileBatch = async (files: UploadFileInput[]) => {
    if (files.length === 0) return;
    let toSend = files;
    const extraRejected: BatchRejectedItem[] = [];
    if (files.length > MAX_BATCH_UPLOAD_FILES) {
      showToast(`Chỉ tải tối đa ${MAX_BATCH_UPLOAD_FILES} tệp mỗi lượt; đang xử lý ${MAX_BATCH_UPLOAD_FILES} tệp đầu tiên.`);
      files.slice(MAX_BATCH_UPLOAD_FILES).forEach((f, idx) => {
        extraRejected.push({
          index: MAX_BATCH_UPLOAD_FILES + idx,
          filename: f.name,
          code: "VALIDATION_ERROR",
          reason: `Vượt giới hạn ${MAX_BATCH_UPLOAD_FILES} tệp/đợt`,
        });
      });
      toSend = files.slice(0, MAX_BATCH_UPLOAD_FILES);
    }

    setUploading(true);
    setRejectedBatchItems([]);
    try {
      const result = await uploadCourseDocumentBatch(toSend, "auto");
      const combinedRejected = [...result.rejected, ...extraRejected];
      setRejectedBatchItems(combinedRejected);

      const classified = result.items.map((item) => ({
        name: item.filename,
        detected: item.detectedDocType ?? item.docType ?? autoDetectDocType(item.filename),
        deduplicated: item.deduplicated,
      }));
      setBatchSummary(classified.length > 0 ? classified : null);

      const examCnt = classified.filter((c) => c.detected === "exam").length;
      const slideCnt = classified.filter((c) => c.detected === "slides").length;
      const currCnt = classified.filter((c) => c.detected === "curr").length;
      if (classified.length > 0 && combinedRejected.length > 0) {
        showToast(
          `Đã nhận ${classified.length} tệp (${slideCnt} Bài giảng • ${examCnt} Đề thi • ${currCnt} Đề cương) và bỏ qua ${combinedRejected.length} tệp không hợp lệ.`
        );
      } else if (classified.length > 0) {
        showToast(
          `Tự nhận diện xong ${classified.length} tệp: ${slideCnt} Bài giảng • ${examCnt} Đề thi • ${currCnt} Đề cương → Đã cập nhật Graph!`
        );
      } else if (combinedRejected.length > 0) {
        showToast(`Có ${combinedRejected.length} tệp bị từ chối — xem chi tiết lý do bên dưới.`);
      }
    } catch (err) {
      showToast(formatApiErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleRetryDoc = async (docId: string) => {
    setRetryingDocId(docId);
    try {
      await retryCourseDocument(docId);
    } finally {
      setRetryingDocId(null);
    }
  };

  const isPollingLive = hasActiveIngestion(documents);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const valid = Array.from(fileList).filter((f) => !f.name.startsWith("."));
    await ingestFileBatch(valid);
    e.target.value = "";
  };

  const handleSampleFolderUpload = async () => {
    await ingestFileBatch([
      { name: "Slide_Ch5_DoThi_BFS_DFS_Dijkstra.pdf", size: 920_000 },
      { name: "DeThi_CuoiKy_CO2003_2025.pdf", size: 420_000 },
      { name: "Syllabus_CapNhat_HK261.pdf", size: 210_000 },
    ]);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    try {
      const res = await studyApi.hybridSearch(activeCourseId, searchQuery, 6);
      setSearchResults(res);
    } catch (err) {
      showToast(formatApiErrorMessage(err));
    } finally {
      setSearching(false);
    }
  };

  const jumpToConceptKeys = (keys: string[]) => {
    if (!graph) return;
    const ids = graph.nodes.filter((n) => keys.includes(n.conceptKey)).map((n) => n.id);
    if (ids.length > 0) highlightNodes(ids, false);
  };

  return (
    <div className="relative flex h-full w-full flex-col">
      {/* Top Floating Bar */}
      <div className="pointer-events-none absolute left-3 right-3 top-2 z-20 sm:left-5 sm:right-5 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={() => setDrawerOpen((v) => !v)}
            className="glass-pill flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-stone-100 hover:border-[#e6c87a]/45"
          >
            {drawerOpen ? <PanelLeftClose className="h-4 w-4 text-[#e6c87a]" /> : <PanelLeftOpen className="h-4 w-4 text-[#e6c87a]" />}
            <span>Database Tài liệu ({documents.length})</span>
          </button>

          <div className="glass-pill hidden items-center gap-3 rounded-full px-3.5 py-2 text-[11px] text-stone-300 xl:flex">
            <span className="flex items-center gap-1 text-rose-300">
              <span className="h-2 w-2 rounded-full bg-rose-400" /> Cần củng cố
            </span>
            <span className="flex items-center gap-1 text-[#f4dfa1]">
              <span className="h-2 w-2 rounded-full bg-[#e6c87a]" /> Đang ôn
            </span>
            <span className="flex items-center gap-1 text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Đã vững
            </span>
            <span className="flex items-center gap-1 text-orange-300">
              <Flame className="h-3 w-3" /> Trọng tâm đề thi
            </span>
          </div>
        </div>

        <button
          onClick={() =>
            triggerChatPrompt(
              "Dựa trên đồ thị kiến thức và trọng tâm đề thi hiện tại, hãy gợi ý các khái niệm cần ưu tiên học trước!"
            )
          }
          className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-[#e6c87a] px-4 py-2 text-xs font-bold text-[#131912] shadow-lg transition hover:brightness-110"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Phân tích lộ trình từ Graph</span>
        </button>
      </div>

      {/* LEFT FLOATING DATABASE DRAWER */}
      {drawerOpen && (
        <div className="glass-panel absolute bottom-3 left-2 right-2 top-14 z-20 flex flex-col sm:bottom-5 sm:left-5 sm:right-auto sm:w-[350px] overflow-hidden rounded-3xl shadow-2xl">
          <div className="grid grid-cols-3 gap-1 border-b border-white/10 bg-black/25 p-2 text-[11px] font-semibold">
            <button
              onClick={() => setDrawerTab("upload")}
              className={`rounded-xl py-1.5 transition ${
                drawerTab === "upload" ? "bg-[#e6c87a] text-[#131912]" : "text-stone-400 hover:text-stone-100"
              }`}
            >
              Folder &amp; Tệp
            </button>
            <button
              onClick={() => setDrawerTab("search")}
              className={`rounded-xl py-1.5 transition ${
                drawerTab === "search" ? "bg-[#e6c87a] text-[#131912]" : "text-stone-400 hover:text-stone-100"
              }`}
            >
              Tra cứu
            </button>
            <button
              onClick={() => setDrawerTab("exam")}
              className={`rounded-xl py-1.5 transition ${
                drawerTab === "exam" ? "bg-[#e6c87a] text-[#131912]" : "text-stone-400 hover:text-stone-100"
              }`}
            >
              Trọng tâm đề
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 text-xs">
            {/* SUB-TAB 1: SMART FOLDER + MULTI-FILE AUTO-CLASSIFY UPLOAD */}
            {drawerTab === "upload" && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-[#e6c87a]/25 bg-[#e6c87a]/10 p-3 text-[11px] text-[#f4dfa1]">
                  <div className="flex items-center gap-1.5 font-bold">
                    <Sparkles className="h-3.5 w-3.5" /> Tự động nhận diện (Auto-Classify)
                  </div>
                  <p className="mt-1 text-stone-300">
                    Kéo thả nhiều file hoặc chọn nguyên <b>Thư mục môn học</b> — AI tự phân loại <b>Bài giảng</b>,{" "}
                    <b>Đề thi</b> hay <b>Đề cương</b> và cập nhật thẳng lên Graph.
                  </p>
                </div>

                {/* Folder + Multi-File Buttons */}
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#e6c87a]/45 bg-black/30 px-2 py-4 text-center transition hover:bg-[#e6c87a]/10">
                    <FolderUp className="h-6 w-6 text-[#e6c87a]" />
                    <span className="mt-1.5 text-[11px] font-bold text-stone-100">Tải cả Folder</span>
                    <span className="mt-0.5 text-[9px] text-stone-400">Quét toàn bộ thư mục</span>
                    <input
                      ref={folderInputRef}
                      type="file"
                      multiple
                      className="hidden"
                      onChange={handleFilesSelected}
                      disabled={uploading}
                    />
                  </label>

                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-black/30 px-2 py-4 text-center transition hover:border-white/40 hover:bg-white/5">
                    <UploadCloud className="h-6 w-6 text-emerald-300" />
                    <span className="mt-1.5 text-[11px] font-bold text-stone-100">Chọn nhiều File</span>
                    <span className="mt-0.5 text-[9px] text-stone-400">PDF / Ảnh bài giảng</span>
                    <input
                      type="file"
                      multiple
                      accept=".pdf,image/*"
                      className="hidden"
                      onChange={handleFilesSelected}
                      disabled={uploading}
                    />
                  </label>
                </div>

                <button
                  disabled={uploading}
                  onClick={() => void handleSampleFolderUpload()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2 text-[11px] font-semibold text-stone-200 transition hover:border-[#e6c87a]/45 hover:text-[#f4dfa1] disabled:opacity-50"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#e6c87a]" />
                      <span>Đang phân loại &amp; cập nhật Graph...</span>
                    </>
                  ) : (
                    <>
                      <FolderUp className="h-3.5 w-3.5 text-[#e6c87a]" />
                      <span>Thử tải Folder mẫu (Slide + Đề thi + Đề cương)</span>
                    </>
                  )}
                </button>

                {/* Recent Auto-Classification Summary */}
                {batchSummary && (
                  <div className="space-y-1 rounded-2xl border border-emerald-400/25 bg-emerald-950/25 p-2.5">
                    <div className="text-[10px] font-bold text-emerald-300">Kết quả tự nhận diện gần nhất:</div>
                    {batchSummary.map((b, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="truncate text-stone-200">{b.name}</span>
                        <div className="flex shrink-0 items-center gap-1">
                          {b.deduplicated && (
                            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-stone-300">
                              Trùng SHA-256
                            </span>
                          )}
                          <span className={`rounded px-1.5 py-0.5 font-bold ${DOC_TYPE_META[b.detected].cls}`}>
                            {DOC_TYPE_META[b.detected].label}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Partial Batch Reject Details (Contract v2.1 rejected[]) */}
                {rejectedBatchItems.length > 0 && (
                  <div className="space-y-1.5 rounded-2xl border border-rose-400/35 bg-rose-950/30 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1 text-[10px] font-bold text-rose-200">
                        <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                        Tệp bị bỏ qua ({rejectedBatchItems.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setRejectedBatchItems([])}
                        className="text-[10px] text-stone-400 hover:text-stone-200"
                      >
                        Ẩn
                      </button>
                    </div>
                    {rejectedBatchItems.map((item, idx) => (
                      <div key={`${item.filename}-${idx}`} className="rounded-xl bg-black/30 px-2 py-1.5 text-[10px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-stone-100">{item.filename}</span>
                          <span className="shrink-0 rounded bg-rose-500/25 px-1.5 py-0.5 font-mono text-[9px] font-bold text-rose-200">
                            {formatRejectedCodeLabel(item.code)}
                          </span>
                        </div>
                        <div className="mt-0.5 text-rose-200/80">{item.reason}</div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                    <span>Kho dữ liệu đang liên kết ({documents.length})</span>
                    {isPollingLive && (
                      <span className="inline-flex items-center gap-1 normal-case text-[#e6c87a]">
                        <Loader2 className="h-3 w-3 animate-spin" /> Đang đồng bộ tiến trình
                      </span>
                    )}
                  </div>
                  {documents.map((doc) => {
                    const stageMeta = INGESTION_STAGE_META[doc.status];
                    const inProgress = isDocumentInProgress(doc.status);
                    return (
                      <div
                        key={doc.id}
                        className="rounded-xl border border-white/10 bg-black/25 px-2.5 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                            <div className="min-w-0">
                              <div className="truncate text-[11px] font-medium text-stone-100">{doc.filename}</div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                                <span className={`rounded px-1.5 py-0.2 font-semibold ${DOC_TYPE_META[doc.docType].cls}`}>
                                  {DOC_TYPE_META[doc.docType].label}
                                </span>
                                <span className="text-stone-400">{doc.pageCount} trang</span>
                                {doc.deduplicated && (
                                  <span className="rounded bg-white/10 px-1.5 py-0.2 text-[9px] text-stone-300">
                                    Đã khử trùng lặp
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {doc.status === "READY" ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          ) : doc.status === "FAILED" ? (
                            <button
                              type="button"
                              onClick={() => void handleRetryDoc(doc.id)}
                              disabled={retryingDocId === doc.id}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2 py-1 text-[10px] font-semibold text-rose-200 hover:bg-rose-500/30 disabled:opacity-50"
                            >
                              <RotateCcw className={`h-3 w-3 ${retryingDocId === doc.id ? "animate-spin" : ""}`} />
                              <span>Thử lại</span>
                            </button>
                          ) : (
                            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#e6c87a]" />
                          )}
                        </div>

                        {inProgress && (
                          <div className="mt-2">
                            <div className="mb-1 flex items-center justify-between text-[9px] text-[#f4dfa1]">
                              <span>{stageMeta.label}...</span>
                              <span className="font-mono">{stageMeta.progressPercent}%</span>
                            </div>
                            <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                              <div
                                className="h-full rounded-full bg-[#e6c87a] transition-all duration-300"
                                style={{ width: `${stageMeta.progressPercent}%` }}
                              />
                            </div>
                          </div>
                        )}

                        {doc.status === "FAILED" && doc.errorMessage && (
                          <div className="mt-1.5 rounded-lg bg-rose-500/10 px-2 py-1 text-[10px] text-rose-200">
                            {doc.failedStep ? `[${doc.failedStep}] ` : ""}
                            {doc.errorMessage}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* SUB-TAB 2: HYBRID SEARCH */}
            {drawerTab === "search" && (
              <div className="space-y-3">
                <form onSubmit={handleSearch} className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm (hỗ trợ không dấu)..."
                      className="w-full rounded-xl border border-white/10 bg-black/35 py-2 pl-8 pr-2 text-xs text-stone-100 focus:border-[#e6c87a]/50 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={searching}
                    className="rounded-xl bg-[#e6c87a] px-3 text-xs font-bold text-[#131912]"
                  >
                    Tìm
                  </button>
                </form>

                {searchResults.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/10 p-4 text-center text-[11px] text-stone-400">
                    Nhập từ khóa (VD: &quot;cay avl&quot;, &quot;double hashing&quot;) để tra cứu đúng trang slide gốc.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {searchResults.map((chunk) => (
                      <div key={chunk.id} className="rounded-xl border border-white/10 bg-black/30 p-2.5">
                        <div className="text-[11px] font-bold text-[#f4dfa1]">{chunk.sectionTitle}</div>
                        <p className="mt-1 text-[11px] leading-relaxed text-stone-300">{chunk.snippet}</p>
                        <div className="mt-1.5 font-mono text-[10px] text-stone-400">
                          {chunk.sourceFile} • Tr. {chunk.pageNumber}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SUB-TAB 3: EXAM DNA WEIGHTS */}
            {drawerTab === "exam" && examDna && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-orange-400/25 bg-orange-500/10 p-3 text-[11px] leading-relaxed text-orange-100">
                  <div className="mb-1 flex items-center gap-1 font-bold text-orange-200">
                    <Flame className="h-3.5 w-3.5" /> Phân tích từ {examDna.analyzedExamsCount} đề thi mẫu
                  </div>
                  {examDna.strategicAdvice}
                </div>

                {examDna.chapterWeights.map((ch, idx) => (
                  <button
                    key={idx}
                    onClick={() => jumpToConceptKeys(ch.topConceptKeys)}
                    className="w-full rounded-2xl border border-white/10 bg-black/25 p-3 text-left transition hover:border-[#e6c87a]/45"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-stone-100">{ch.chapter}</span>
                      <span className="font-mono text-xs font-bold text-[#e6c87a]">{ch.weightPercent}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#e6c87a] to-orange-400"
                        style={{ width: `${ch.weightPercent}%` }}
                      />
                    </div>
                    <div className="mt-1.5 text-[10px] text-[#e6c87a]/90">Bấm để soi node trên Graph →</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* FULL-BLEED INTERACTIVE GRAPH CANVAS */}
      <div className="relative flex-1">
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          onNodeClick={(_ev, node) => setSelectedNodeId(node.id)}
          onPaneClick={() => setSelectedNodeId(null)}
          fitView
        >
          <Background gap={26} size={1} color="rgba(255,255,255,0.08)" />
          <Controls className="!bottom-5 !left-[370px] !overflow-hidden !rounded-2xl !border !border-white/10 !shadow-xl" />
          <MiniMap
            className="!bottom-5 !right-3 sm:!right-5 md:!right-20 !rounded-2xl !border !border-white/10 !bg-[#0d140f]/85 !backdrop-blur-md"
            maskColor="rgba(0,0,0,0.45)"
            nodeColor={(n) => {
              const color = (n.data as ConceptFlowNode["data"])?.concept?.heatmapColor;
              if (color === "red") return "#fb7185";
              if (color === "yellow") return "#e6c87a";
              return "#34d399";
            }}
          />
        </ReactFlow>

        {/* RIGHT NODE DETAIL DRAWER */}
        {selectedConcept && (
          <div className="glass-panel absolute bottom-3 left-2 right-2 top-14 z-20 flex flex-col sm:bottom-20 sm:left-auto sm:right-5 sm:w-80 md:right-20 overflow-hidden rounded-3xl shadow-2xl">
            <div className="flex items-start justify-between border-b border-white/10 p-4">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                  {selectedConcept.chapter}
                </div>
                <h3 className="mt-0.5 text-sm font-bold text-stone-100">{selectedConcept.label}</h3>
              </div>
              <button
                onClick={() => setSelectedNodeId(null)}
                className="rounded-full p-1 text-stone-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
              <p className="leading-relaxed text-stone-300">{selectedConcept.summary}</p>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
                  <div className="text-[10px] text-stone-400">Mức độ hiểu</div>
                  <div className="mt-0.5 font-mono text-base font-bold text-stone-100">
                    {Math.round(selectedConcept.masteryScore * 100)}%
                  </div>
                </div>
                <div className="rounded-2xl border border-orange-400/25 bg-orange-500/10 p-3">
                  <div className="text-[10px] text-orange-300">Trọng tâm đề thi</div>
                  <div className="mt-0.5 font-mono text-base font-bold text-orange-200">
                    {Math.round(selectedConcept.examWeight * 100)}%
                  </div>
                </div>
              </div>

              {prerequisiteNodes.length > 0 && (
                <div className="rounded-2xl border border-[#e6c87a]/25 bg-[#e6c87a]/10 p-3">
                  <div className="flex items-center gap-1.5 font-semibold text-[#f4dfa1]">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>Kiến thức nền tiên quyết</span>
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {prerequisiteNodes.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => setSelectedNodeId(p.id)}
                        className="flex w-full items-center justify-between rounded-xl bg-black/30 px-2.5 py-1.5 text-left hover:bg-black/45"
                      >
                        <span className="font-medium text-stone-200">{p.label}</span>
                        <span className="font-mono text-[11px] font-bold text-[#e6c87a]">
                          {Math.round(p.masteryScore * 100)}%
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="mb-1.5 flex items-center gap-1 font-semibold text-stone-300">
                  <BookOpen className="h-3.5 w-3.5 text-[#e6c87a]" />
                  <span>Trích dẫn nguồn</span>
                </div>
                <div className="space-y-1">
                  {selectedConcept.sourceCitations.map((cit, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-white/10 bg-black/25 px-2.5 py-1.5 font-mono text-[11px] text-stone-300"
                    >
                      {cit.file} — Tr. {cit.pages.join(", ")}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-white/10 bg-black/25 p-3">
              <button
                onClick={() => setActiveTab("workspace")}
                className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#e6c87a] px-3 py-2 text-xs font-bold text-[#131912] hover:brightness-110"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Học chủ đề này trong Workspace</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setActiveTab("exam-studio")}
                  className="flex items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2 py-1.5 text-xs font-medium text-stone-200 hover:bg-white/10"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5 text-[#e6c87a]" />
                  <span>Sinh đề thi</span>
                </button>
                <button
                  onClick={() => setActiveTab("daily-review")}
                  className="flex items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2 py-1.5 text-xs font-medium text-stone-200 hover:bg-white/10"
                >
                  <Layers className="h-3.5 w-3.5 text-emerald-300" />
                  <span>Active Recall</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function KnowledgeGraphCanvas() {
  return (
    <ReactFlowProvider>
      <DatabaseGraphInner />
    </ReactFlowProvider>
  );
}
