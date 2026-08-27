"use client";

import { useEffect, useState } from "react";
import { getHistory, type GapAnalysisLogResponse, type GapAnalysisResponse } from "@/lib/api";
import GapAnalysisView from "@/components/GapAnalysisView";

// ---------------------------------------------------------------------------
// Relative timestamp — manual, no extra dependency
// ---------------------------------------------------------------------------
function timeAgo(isoString: string): string {
  const diff = Date.now() - new Date(isoString).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

const READINESS_COLOUR: Record<string, string> = {
  "Highly Qualified": "text-indigo-400 bg-indigo-400/10 border-indigo-400/25",
  "Role Ready":       "text-emerald-400 bg-emerald-400/10 border-emerald-400/25",
  "Developing":       "text-yellow-400 bg-yellow-400/10 border-yellow-400/25",
  "Early Stage":      "text-red-400 bg-red-400/10 border-red-400/25",
};

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------
interface Props {
  profileId: string;
  /** Called when the user wants to return to the recommendations view. */
  onBack: () => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function HistoryView({ profileId, onBack }: Props) {
  const [entries, setEntries] = useState<GapAnalysisLogResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // The selected entry is stored as its full analysis object + the job title
  // extracted from target_role. No extra API call — pure read of stored data.
  const [detail, setDetail] = useState<{
    analysis: GapAnalysisResponse;
    jobTitle: string;
    timestamp: string;
    analysisLogId: string;  // the GapAnalysisLog.id — passed to GapAnalysisView for quest creation
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await getHistory(profileId);
        if (!cancelled) setEntries(data);
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load history.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [profileId]);

  // ── Detail view (historical analysis) ───────────────────────────────────
  // This renders a stored GapAnalysisResponse directly — no new API call,
  // no new GapAnalysisLog write. GapAnalysisView accepts plain props.
  if (detail) {
    return (
      <div className="space-y-4">
        {/* Back nav */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setDetail(null)}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white
                       transition-colors duration-150"
          >
            ← Back to history
          </button>
          <span className="text-slate-700">·</span>
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white
                       transition-colors duration-150"
          >
            ↩ Back to recommendations
          </button>
          <span className="ml-auto text-xs text-slate-600">{timeAgo(detail.timestamp)}</span>
        </div>

        <GapAnalysisView
          analysis={detail.analysis}
          jobTitle={detail.jobTitle}
          analysisLogId={detail.analysisLogId}
          profileId={profileId}
          onStartQuest={() => {/* Quests tab will reload on next visit */}}
        />
      </div>
    );
  }

  // ── History list ─────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      {/* Header row */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white">Past Analyses</h2>
        <button
          onClick={onBack}
          className="text-xs text-slate-500 hover:text-white border border-white/10
                     hover:border-white/20 px-3 py-1.5 rounded-lg transition-all duration-150"
        >
          ← Recommendations
        </button>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <div className="w-7 h-7 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-slate-400">Loading history…</p>
        </div>
      )}

      {/* Error */}
      {error && !loading && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-5 py-4 text-sm text-red-400">
          {error}
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && entries.length === 0 && (
        <div className="rounded-2xl bg-white/5 border border-white/10 px-6 py-12 text-center">
          <p className="text-2xl mb-3">📋</p>
          <p className="text-sm font-medium text-slate-300 mb-1">No analyses yet</p>
          <p className="text-xs text-slate-500">
            Select a role on the recommendations page and click{" "}
            <span className="text-indigo-400 font-medium">Analyse this role</span> to get started.
          </p>
        </div>
      )}

      {/* Entry list — newest first (backend sorts by created_at desc) */}
      {!loading && !error && entries.length > 0 && (
        <div className="space-y-3">
          {entries.map((entry) => {
            const result = entry.analysis_result;
            if (!result) return null; // guard against null (shouldn't happen post-analysis)

            const readinessClass =
              READINESS_COLOUR[result.readiness_band] ?? READINESS_COLOUR["Developing"];

            return (
              <button
                key={entry.id}
                onClick={() =>
                  setDetail({
                    analysis: result,
                    jobTitle: result.target_role,
                    timestamp: entry.created_at,
                    analysisLogId: entry.id,
                  })
                }
                className="w-full text-left rounded-xl border border-white/10 bg-white/5
                           hover:bg-white/[0.08] hover:border-white/20
                           px-5 py-4 transition-all duration-150
                           focus:outline-none focus:ring-2 focus:ring-indigo-500
                           active:scale-[0.99]"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate mb-1.5">
                      {result.target_role}
                    </p>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px]
                                  font-medium border ${readinessClass}`}
                    >
                      {result.readiness_band}
                    </span>
                  </div>

                  <div className="flex-shrink-0 text-right">
                    <p className="text-xs text-slate-500 tabular-nums mb-1">
                      {timeAgo(entry.created_at)}
                    </p>
                    <span className="text-[11px] text-slate-600">
                      {result.analysis_confidence} confidence
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
