"use client";

import { useEffect, useState } from "react";
import { getRecommendations, type JobRecommendation } from "@/lib/api";

interface Props {
  candidateId: string;
}

export default function RecommendationsView({ candidateId }: Props) {
  const [recommendations, setRecommendations] = useState<JobRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<JobRecommendation | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await getRecommendations(candidateId);
        if (!cancelled) setRecommendations(data);
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load recommendations.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [candidateId]);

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
      <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-6 py-5 text-sm text-red-400">
        {error}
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
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-lg font-semibold text-white">Top Matches</h2>
        <span className="text-xs text-slate-500">{recommendations.length} roles found</span>
      </div>

      {/* Selected job banner */}
      {selectedJob && (
        <div className="rounded-xl bg-indigo-500/10 border border-indigo-500/30 px-5 py-3 flex items-center gap-3">
          <span className="text-indigo-400 text-lg">✓</span>
          <div>
            <p className="text-xs text-indigo-400 font-medium uppercase tracking-wide">Selected for analysis</p>
            <p className="text-sm text-white font-semibold">{selectedJob.title}</p>
          </div>
          <span className="ml-auto text-xs text-slate-500 italic">Gap analysis coming in Phase 3</span>
        </div>
      )}

      {/* Job cards */}
      <div className="space-y-3">
        {recommendations.map((job, index) => {
          const pct = Math.round(job.similarity_score * 100);
          const isSelected = selectedJob?.id === job.id;
          return (
            <button
              key={job.id}
              onClick={() => setSelectedJob(isSelected ? null : job)}
              className={`w-full text-left rounded-xl border px-5 py-4 transition-all duration-150
                          focus:outline-none focus:ring-2 focus:ring-indigo-500
                          active:scale-[0.99]
                          ${isSelected
                  ? "bg-indigo-500/15 border-indigo-500/50 shadow-lg shadow-indigo-500/10"
                  : "bg-white/5 border-white/10 hover:bg-white/8 hover:border-white/20"
                }`}
            >
              <div className="flex items-start justify-between gap-4">
                {/* Rank + info */}
                <div className="flex items-start gap-3 min-w-0">
                  <span className="mt-0.5 flex-shrink-0 w-6 h-6 rounded-full bg-slate-700 text-xs
                                   font-bold text-slate-400 flex items-center justify-center">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{job.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {job.department ?? "General"}
                    </p>
                  </div>
                </div>

                {/* Score badge */}
                <div className="flex-shrink-0 flex flex-col items-end gap-1.5">
                  <span className={`text-sm font-bold tabular-nums
                    ${pct >= 75 ? "text-emerald-400" : pct >= 55 ? "text-yellow-400" : "text-slate-400"}`}>
                    {pct}%
                  </span>
                  {/* Visual bar */}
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
    </div>
  );
}
