"use client";

import React, { useCallback, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { WorkspaceProvider, useWorkspace } from "@/store/workspace-store";
import { AuthLandingView } from "@/components/modules/auth/AuthLandingView";
import { TopStatusBar } from "@/components/layout/TopStatusBar";
import { NavDrawer } from "@/components/layout/NavDrawer";
import { RightFeatureDock } from "@/components/layout/RightFeatureDock";
import { ComingSoonPanel } from "@/components/common/ComingSoonPanel";
import { useIsMobile } from "@/lib/use-is-mobile";
import { SecondBrainDashboard } from "@/components/modules/dashboard/SecondBrainDashboard";
import { CalendarPlanView } from "@/components/modules/planning/CalendarPlanView";
import { StudyWorkspaceView } from "@/components/modules/workspace/StudyWorkspaceView";
import { ExamStudioView } from "@/components/modules/study/ExamStudioView";
import { KnowledgeGraphCanvas } from "@/components/modules/graph/KnowledgeGraphCanvas";
import { FlashcardDeckView } from "@/components/modules/study/FlashcardDeckView";
import { QnaChatbotView } from "@/components/modules/study/QnaChatbotView";
import { ProfileConfigView } from "@/components/modules/planning/ProfileConfigView";
import { AgentChatPanel } from "@/components/modules/chat/AgentChatPanel";

function MainWorkspaceShell() {
  const { isAuthenticated, activeTab, activeWorkspaceTaskId, toastMessage } = useWorkspace();
  const [menuOpen, setMenuOpen] = useState(false);
  const isMobile = useIsMobile();
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  if (!isAuthenticated) {
    return <AuthLandingView />;
  }

  const showFloatingAgentOrb = activeTab !== "qna" && !(activeTab === "workspace" && Boolean(activeWorkspaceTaskId));

  return (
    <div className="second-brain-bg brain-grid-overlay relative flex h-[100dvh] w-full flex-col overflow-hidden">
      <TopStatusBar onMenuClick={() => setMenuOpen(true)} menuOpen={menuOpen} />

      <main className="relative min-h-0 flex-1 overflow-hidden">
        {activeTab === "dashboard" && <SecondBrainDashboard />}
        {activeTab === "plans" && <CalendarPlanView />}
        {activeTab === "workspace" && <StudyWorkspaceView />}
        {activeTab === "exam-studio" && <ExamStudioView />}
        {activeTab === "database" &&
          (isMobile ? (
            <ComingSoonPanel title="Tài liệu & Bản đồ tri thức" />
          ) : (
            <KnowledgeGraphCanvas />
          ))}
        {activeTab === "daily-review" && <FlashcardDeckView />}
        {activeTab === "qna" && <QnaChatbotView />}
        {activeTab === "config" && <ProfileConfigView />}
      </main>

      {/* Desktop: original right-side dock | Mobile: hamburger drawer */}
      <RightFeatureDock />
      <NavDrawer open={menuOpen} onClose={closeMenu} />

      {showFloatingAgentOrb && <AgentChatPanel />}

      {toastMessage && (
        <div className="glass-pill fixed bottom-5 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border-[#e6c87a]/35 px-4 py-2.5 text-xs font-semibold text-stone-100 shadow-2xl">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <WorkspaceProvider>
      <MainWorkspaceShell />
    </WorkspaceProvider>
  );
}
