"use client";

import type { JobRecommendation } from "@/lib/api";

/**
 * RecommendationsView — pure display component.
 *
 * All data fetching is owned by the parent (page.tsx) so that results
 * survive tab switches. This component never triggers a network request;
 * it just renders whatever it receives as props.
 *
 * The `onRefresh` callback is wired to a manual "Refresh" button —
 * the only way to re-run the recommendation call.
 */

interface Props {
  recommendations: JobRecommendation[];
  loading: boolean;
  error: string | null;
  selectedJob: JobRecommendation | null;
  onSelectJob: (job: JobRecommendation | null) => void;
  onRefresh: () => void;
}

export default function RecommendationsView({
  recommendations,
  loading,
  error,
  selectedJob,
  onSelectJob,
  onRefresh,
}: Props) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-slate-400">Finding your best-matched roles…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-5 py-4 flex items-start gap-3">
        <span className="text-red-400 text-lg flex-shrink-0">✕</span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-red-400">Failed to load recommendations</p>
          <p className="text-xs text-red-400/70 mt-1 break-words">{error}</p>
        </div>
        <button
          onClick={onRefresh}
          className="flex-shrink-0 text-xs text-red-400 hover:text-white border border-red-500/30
                     hover:border-red-400 px-3 py-1.5 rounded-lg transition-all duration-150"
        >
          Retry
        </button>
      </div>
    );
  }

  if (recommendations.length === 0) {
    return (
      <div className="rounded-xl bg-white/5 border border-white/10 px-6 py-10 text-center">
        <p className="text-slate-400 text-sm">
          No recommendations found. Make sure jobs have been ingested into the database.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Header row with manual refresh button */}
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-lg font-semibold text-white">Top Matches</h2>
        <button
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300
                     border border-white/10 hover:border-white/20 px-2.5 py-1.5 rounded-lg
                     transition-all duration-150"
          title="Refresh recommendations"
        >
          {/* Refresh icon */}
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round"
              d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
          </svg>
          Refresh
        </button>
      </div>

      {recommendations.map((job, index) => {
        // similarity_score is already 1 - distance from the server — display directly as %.
        // Higher number = better match. No inversion needed here.
        const pct = Math.round(job.similarity_score * 100);
        const isSelected = selectedJob?.id === job.id;
        return (
          <button
            key={job.id}
            onClick={() => onSelectJob(isSelected ? null : job)}
            className={`w-full text-left rounded-xl border px-5 py-4 transition-all duration-150
                        focus:outline-none focus:ring-2 focus:ring-indigo-500
                        active:scale-[0.99]
                        ${isSelected
                ? "bg-indigo-500/15 border-indigo-500/50 shadow-lg shadow-indigo-500/10"
                : "bg-white/5 border-white/10 hover:bg-white/[0.08] hover:border-white/20"
              }`}
          >
            <div className="flex items-start justify-between gap-4">
              {/* Rank + info */}
              <div className="flex items-start gap-3 min-w-0">
                <span className={`mt-0.5 flex-shrink-0 w-6 h-6 rounded-full text-xs
                                 font-bold flex items-center justify-center
                                 ${isSelected ? "bg-indigo-500/30 text-indigo-300" : "bg-slate-700 text-slate-400"}`}>
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{job.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{job.department ?? "General"}</p>
                </div>
              </div>

              {/* Score badge + bar */}
              <div className="flex-shrink-0 flex flex-col items-end gap-1.5">
                <span className={`text-sm font-bold tabular-nums
                  ${pct >= 75 ? "text-emerald-400" : pct >= 55 ? "text-yellow-400" : "text-slate-400"}`}>
                  {pct}%
                </span>
                <div className="w-20 h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500
                      ${pct >= 75 ? "bg-emerald-400" : pct >= 55 ? "bg-yellow-400" : "bg-slate-500"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-[10px] text-slate-600">match</span>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
