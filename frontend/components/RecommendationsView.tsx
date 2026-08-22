"use client";

import { useEffect, useState } from "react";
import { getRecommendations, type JobRecommendation } from "@/lib/api";

interface Props {
  candidateId: string;
  selectedJob: JobRecommendation | null;
  onSelectJob: (job: JobRecommendation | null) => void;
}

export default function RecommendationsView({ candidateId, selectedJob, onSelectJob }: Props) {
  const [recommendations, setRecommendations] = useState<JobRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
    <div className="space-y-3">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-lg font-semibold text-white">Top Matches</h2>
        <span className="text-xs text-slate-500">{recommendations.length} roles found</span>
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
