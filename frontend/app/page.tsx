"use client";

import { useState } from "react";
import { useCurrentUser } from "@/contexts/CurrentUserContext";
import ProfileCompletionForm from "@/components/ProfileCompletionForm";
import RecommendationsView from "@/components/RecommendationsView";
import GapAnalysisView from "@/components/GapAnalysisView";
import HistoryView from "@/components/HistoryView";
import { analyzeGap, type JobRecommendation, type GapAnalysisResponse } from "@/lib/api";

type AnalysisState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: GapAnalysisResponse }
  | { status: "error"; message: string };

type ActiveView = "recommendations" | "history";

export default function DashboardPage() {
  const { session, logout } = useCurrentUser();

  const [profileComplete, setProfileComplete] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>("recommendations");
  const [selectedJob, setSelectedJob] = useState<JobRecommendation | null>(null);
  const [analysisState, setAnalysisState] = useState<AnalysisState>({ status: "idle" });

  if (!session) return null;

  function handleProfileComplete() {
    setProfileComplete(true);
  }

  function handleSelectJob(job: JobRecommendation | null) {
    setSelectedJob(job);
    setAnalysisState({ status: "idle" });
  }

  async function handleAnalyse() {
    if (!selectedJob) return;
    setAnalysisState({ status: "loading" });
    try {
      const data = await analyzeGap({
        candidate_id: session!.profile_id,
        target_job_id: selectedJob.id,
      });
      setAnalysisState({ status: "success", data });
    } catch (err) {
      setAnalysisState({
        status: "error",
        message: err instanceof Error ? err.message : "Analysis failed. Please try again.",
      });
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900">
      {/* ── Sticky nav ── */}
      <header className="border-b border-white/5 px-6 py-4 flex items-center justify-between
                         sticky top-0 z-10 bg-slate-900/80 backdrop-blur-sm">
        <div className="flex items-center gap-4">
          <span className="text-white font-bold text-sm tracking-tight">Career Digital Twin</span>
          {/* View tabs — only visible once profile is complete */}
          {profileComplete && (
            <nav className="flex items-center gap-1 ml-2">
              <button
                onClick={() => setActiveView("recommendations")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150
                  ${activeView === "recommendations"
                    ? "bg-white/10 text-white"
                    : "text-slate-500 hover:text-slate-300"
                  }`}
              >
                Roles
              </button>
              <button
                onClick={() => setActiveView("history")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150
                  ${activeView === "history"
                    ? "bg-white/10 text-white"
                    : "text-slate-500 hover:text-slate-300"
                  }`}
              >
                History
              </button>
            </nav>
          )}
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right hidden sm:block">
            <p className="text-xs text-white font-medium">{session.name ?? "—"}</p>
            <p className="text-xs text-slate-500">{session.email}</p>
          </div>
          <button
            onClick={logout}
            className="text-xs text-slate-500 hover:text-white border border-white/10
                       hover:border-white/20 px-3 py-1.5 rounded-lg transition-all duration-150"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-12">
        {/* ── Gate: profile not yet complete ── */}
        {!profileComplete ? (
          <ProfileCompletionForm
            profileId={session.profile_id}
            onComplete={handleProfileComplete}
          />

        /* ── History view ── */
        ) : activeView === "history" ? (
          <HistoryView
            profileId={session.profile_id}
            onBack={() => setActiveView("recommendations")}
          />

        /* ── Recommendations + gap analysis view ── */
        ) : (
          <div className="space-y-8">
            {/* Welcome */}
            <div>
              <h1 className="text-2xl font-bold text-white">
                Welcome, <span className="text-indigo-400">{session.name ?? "there"}</span>
              </h1>
              <p className="text-sm text-slate-400 mt-1">
                Select a role below to analyse your fit.
              </p>
            </div>

            {/* Recommendations list */}
            <RecommendationsView
              candidateId={session.profile_id}
              selectedJob={selectedJob}
              onSelectJob={handleSelectJob}
            />

            {/* Analyse button — appears once a job is selected */}
            {selectedJob && (
              <div className="rounded-xl bg-white/5 border border-white/10 px-5 py-4
                              flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-0.5">
                    Selected role
                  </p>
                  <p className="text-sm font-semibold text-white truncate">{selectedJob.title}</p>
                </div>
                <button
                  onClick={handleAnalyse}
                  disabled={analysisState.status === "loading"}
                  className="flex-shrink-0 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500
                             text-sm font-semibold text-white
                             disabled:opacity-50 disabled:cursor-not-allowed
                             focus:outline-none focus:ring-2 focus:ring-indigo-500
                             transition-all duration-150 active:scale-[0.98]"
                >
                  {analysisState.status === "loading" ? "Analysing…" : "Analyse this role →"}
                </button>
              </div>
            )}

            {/* Loading state — intentionally verbose */}
            {analysisState.status === "loading" && (
              <div className="rounded-2xl bg-indigo-500/5 border border-indigo-500/20 px-6 py-10
                              flex flex-col items-center gap-4 text-center">
                <div className="relative w-14 h-14">
                  <div className="absolute inset-0 rounded-full border-2 border-indigo-500/20" />
                  <div className="absolute inset-0 rounded-full border-2 border-indigo-500
                                  border-t-transparent animate-spin" />
                  <span className="absolute inset-0 flex items-center justify-center text-xl">🤖</span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-indigo-300">
                    Gemini is analysing your profile…
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    This typically takes 5–15 seconds. Hang tight.
                  </p>
                </div>
                <div className="flex gap-1.5 mt-2">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce"
                      style={{ animationDelay: `${i * 0.15}s` }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Error state with retry */}
            {analysisState.status === "error" && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-5 py-4
                              flex items-start gap-3">
                <span className="text-red-400 text-lg flex-shrink-0">✕</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-red-400">Analysis failed</p>
                  <p className="text-xs text-red-400/70 mt-1 break-words">{analysisState.message}</p>
                </div>
                <button
                  onClick={handleAnalyse}
                  className="flex-shrink-0 text-xs text-red-400 hover:text-white border
                             border-red-500/30 hover:border-red-400 px-3 py-1.5 rounded-lg
                             transition-all duration-150"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Fresh gap analysis results */}
            {analysisState.status === "success" && selectedJob && (
              <>
                <GapAnalysisView
                  analysis={analysisState.data}
                  jobTitle={selectedJob.title}
                />
                {/* Prompt to view history after analysis completes */}
                <div className="rounded-xl bg-white/5 border border-white/5 px-5 py-3
                                flex items-center justify-between">
                  <p className="text-xs text-slate-500">
                    This analysis has been saved to your history.
                  </p>
                  <button
                    onClick={() => setActiveView("history")}
                    className="text-xs text-indigo-400 hover:text-indigo-300 font-medium
                               transition-colors duration-150"
                  >
                    View all past analyses →
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
