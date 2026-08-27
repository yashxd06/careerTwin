"use client";

import { useEffect, useState, useCallback } from "react";
import {
  getActiveQuests,
  getCompletedQuests,
  getRecommendedQuests,
  createQuest,
  completeQuest,
  abandonQuest,
  addQuestProgress,
  type Quest,
  type RecommendedQuestItem,
} from "@/lib/api";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const PRIORITY_STYLE: Record<string, { dot: string; text: string; bg: string }> = {
  Critical: { dot: "bg-red-400",    text: "text-red-400",    bg: "bg-red-400/10 border-red-400/25" },
  High:     { dot: "bg-orange-400", text: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/25" },
  Medium:   { dot: "bg-yellow-400", text: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/25" },
  Low:      { dot: "bg-slate-400",  text: "text-slate-400",  bg: "bg-slate-400/10 border-slate-400/20" },
};

function daysAgo(isoStr: string): string {
  const diff = Date.now() - new Date(isoStr).getTime();
  const days = Math.floor(diff / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

function formatDate(isoStr: string | null): string {
  if (!isoStr) return "—";
  return new Date(isoStr).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });
}

// ---------------------------------------------------------------------------
// Progress note sub-component
// ---------------------------------------------------------------------------
function ProgressInput({
  questId,
  onSave,
}: {
  questId: string;
  onSave: (updated: Quest) => void;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!note.trim()) return;
    setSaving(true);
    try {
      const updated = await addQuestProgress(questId, note.trim());
      onSave(updated);
      setNote("");
      setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="text-xs text-slate-400 hover:text-white border border-white/10
                   hover:border-white/20 px-2.5 py-1 rounded-lg transition-all duration-150"
      >
        Log progress
      </button>
    );
  }

  return (
    <div className="mt-3 space-y-2">
      <textarea
        autoFocus
        rows={2}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="What did you work on today?"
        className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white
                   text-xs placeholder-slate-500 resize-none
                   focus:outline-none focus:ring-1 focus:ring-indigo-500"
      />
      <div className="flex gap-2">
        <button
          onClick={handleSave}
          disabled={saving || !note.trim()}
          className="text-xs px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500
                     text-white disabled:opacity-50 transition-all duration-150"
        >
          {saving ? "Saving…" : "Save note"}
        </button>
        <button
          onClick={() => { setOpen(false); setNote(""); }}
          className="text-xs px-3 py-1 rounded-lg text-slate-500 hover:text-white transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Active quest card
// ---------------------------------------------------------------------------
function ActiveQuestCard({
  quest,
  onUpdated,
}: {
  quest: Quest;
  onUpdated: (q: Quest) => void;
}) {
  const [completing, setCompleting] = useState(false);
  const [abandoning, setAbandoning] = useState(false);
  const style = PRIORITY_STYLE[quest.priority] ?? PRIORITY_STYLE["Low"];

  async function handleComplete() {
    setCompleting(true);
    try { onUpdated(await completeQuest(quest.id)); } finally { setCompleting(false); }
  }
  async function handleAbandon() {
    setAbandoning(true);
    try { onUpdated(await abandonQuest(quest.id)); } finally { setAbandoning(false); }
  }

  return (
    <div className={`rounded-xl border px-5 py-4 ${style.bg}`}>
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${style.dot}`} />
          <span className="text-sm font-semibold text-white truncate">{quest.topic}</span>
        </div>
        <span className={`text-[11px] font-bold uppercase tracking-wide flex-shrink-0 ${style.text}`}>
          {quest.priority}
        </span>
      </div>

      <p className="text-xs text-slate-500 mb-1">
        for <span className="text-slate-400">{quest.source_role}</span>
      </p>
      <p className="text-xs text-slate-500 mb-3">
        Started {daysAgo(quest.started_at)} · Target: {quest.target_weeks}w
      </p>

      {/* Progress notes */}
      {quest.progress_notes.length > 0 && (
        <div className="mb-3 space-y-1.5 border-l-2 border-white/10 pl-3">
          {quest.progress_notes.slice(-3).map((n, i) => (
            <div key={i} className="text-xs text-slate-400">
              <span className="text-slate-600">{new Date(n.timestamp).toLocaleDateString()} — </span>
              {n.note}
            </div>
          ))}
          {quest.progress_notes.length > 3 && (
            <p className="text-[10px] text-slate-600">
              +{quest.progress_notes.length - 3} earlier notes
            </p>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2 flex-wrap">
        <ProgressInput questId={quest.id} onSave={onUpdated} />
        <button
          onClick={handleComplete}
          disabled={completing}
          className="text-xs text-emerald-400 hover:text-emerald-300 border border-emerald-500/30
                     hover:border-emerald-400/50 px-2.5 py-1 rounded-lg
                     disabled:opacity-50 transition-all duration-150"
        >
          {completing ? "…" : "Mark complete"}
        </button>
        <button
          onClick={handleAbandon}
          disabled={abandoning}
          className="text-xs text-slate-600 hover:text-slate-400 transition-colors duration-150"
        >
          {abandoning ? "…" : "Abandon"}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Recommended quest card
// ---------------------------------------------------------------------------
function RecommendedQuestCard({
  item,
  profileId,
  onStarted,
}: {
  item: RecommendedQuestItem;
  profileId: string;
  onStarted: (q: Quest) => void;
}) {
  const [starting, setStarting] = useState(false);
  const style = PRIORITY_STYLE[item.priority] ?? PRIORITY_STYLE["Low"];

  async function handleStart() {
    setStarting(true);
    try {
      const quest = await createQuest({
        profile_id: profileId,
        source_analysis_log_id: item.source_analysis_log_id,
        topic: item.topic,
        source_role: item.source_role,
        priority: item.priority,
        target_weeks: item.target_weeks,
        justification: item.justification,
      });
      onStarted(quest);
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-5 py-4">
      <div className="flex items-start justify-between gap-3 mb-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${style.dot}`} />
          <span className="text-sm font-semibold text-white truncate">{item.topic}</span>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className={`text-[11px] font-bold uppercase tracking-wide ${style.text}`}>
            {item.priority}
          </span>
          <span className="text-xs text-slate-500">~{item.target_weeks}w</span>
        </div>
      </div>
      <p className="text-xs text-slate-500 mb-2">
        from <span className="text-slate-400">{item.source_role}</span>
      </p>
      <p className="text-xs text-slate-500 leading-relaxed mb-3">{item.justification}</p>
      <button
        onClick={handleStart}
        disabled={starting}
        className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600/80 hover:bg-indigo-500
                   text-white font-medium disabled:opacity-50
                   transition-all duration-150 active:scale-[0.98]"
      >
        {starting ? "Starting…" : "Start Quest →"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// QuestsView — main component
// ---------------------------------------------------------------------------
interface Props {
  profileId: string;
}

export default function QuestsView({ profileId }: Props) {
  const [activeQuests, setActiveQuests] = useState<Quest[]>([]);
  const [recommended, setRecommended] = useState<RecommendedQuestItem[]>([]);
  const [completedQuests, setCompletedQuests] = useState<Quest[]>([]);
  const [showCompleted, setShowCompleted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [active, recs, completed] = await Promise.all([
        getActiveQuests(profileId),
        getRecommendedQuests(profileId),
        getCompletedQuests(profileId),
      ]);
      setActiveQuests(active);
      setRecommended(recs);
      setCompletedQuests(completed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load quests.");
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => { load(); }, [load]);

  // Called when a quest is updated (progress/complete/abandon) — patch local state
  function handleQuestUpdated(updated: Quest) {
    if (updated.status === "active") {
      setActiveQuests((prev) =>
        prev.map((q) => (q.id === updated.id ? updated : q))
      );
    } else {
      // Remove from active, add to completed if appropriate, refresh recommended
      setActiveQuests((prev) => prev.filter((q) => q.id !== updated.id));
      if (updated.status === "completed") {
        setCompletedQuests((prev) => [updated, ...prev]);
      }
      // Refresh recommended since topic is now excluded
      getRecommendedQuests(profileId).then(setRecommended).catch(() => {});
    }
  }

  // Called when a new quest is started from Recommended
  function handleQuestStarted(quest: Quest) {
    setActiveQuests((prev) => [...prev, quest]);
    setRecommended((prev) =>
      prev.filter((r) => r.topic.toLowerCase() !== quest.topic.toLowerCase())
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <div className="w-7 h-7 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-slate-400">Loading quests…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-5 py-4 flex items-start gap-3">
        <span className="text-red-400 text-lg">✕</span>
        <div>
          <p className="text-sm font-semibold text-red-400">Failed to load quests</p>
          <p className="text-xs text-red-400/70 mt-1">{error}</p>
        </div>
        <button
          onClick={load}
          className="ml-auto text-xs text-red-400 hover:text-white border border-red-500/30
                     hover:border-red-400 px-3 py-1.5 rounded-lg transition-all duration-150"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {/* ── Section 1: Active Quests ── */}
      <section>
        <h2 className="text-lg font-semibold text-white mb-4">Active Quests</h2>
        {activeQuests.length === 0 ? (
          <div className="rounded-xl bg-white/5 border border-white/10 px-6 py-8 text-center">
            <p className="text-sm text-slate-400">
              No active quests yet — start one from your recommendations below.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {activeQuests.map((q) => (
              <ActiveQuestCard key={q.id} quest={q} onUpdated={handleQuestUpdated} />
            ))}
          </div>
        )}
      </section>

      {/* ── Section 2: Recommended ── */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-white">Recommended</h2>
          <span className="text-xs text-slate-500">
            From your last 3 analyses · deduped by topic
          </span>
        </div>
        {recommended.length === 0 ? (
          <div className="rounded-xl bg-white/5 border border-white/10 px-6 py-8 text-center">
            <p className="text-sm text-slate-400">
              {activeQuests.length > 0
                ? "All recommended topics are already in your active or completed quests."
                : "Run a gap analysis first to generate recommendations."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {recommended.map((item) => (
              <RecommendedQuestCard
                key={`${item.source_analysis_log_id}-${item.topic}`}
                item={item}
                profileId={profileId}
                onStarted={handleQuestStarted}
              />
            ))}
          </div>
        )}
      </section>

      {/* ── Section 3: Completed (toggle) ── */}
      <section>
        <button
          onClick={() => setShowCompleted((v) => !v)}
          className="flex items-center gap-2 text-sm text-slate-500 hover:text-slate-300
                     transition-colors duration-150"
        >
          <svg
            className={`w-4 h-4 transition-transform duration-200 ${showCompleted ? "rotate-90" : ""}`}
            fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />
          </svg>
          {showCompleted ? "Hide" : "View"} completed quests
          {completedQuests.length > 0 && (
            <span className="ml-1 text-xs text-slate-600">({completedQuests.length})</span>
          )}
        </button>

        {showCompleted && (
          <div className="mt-4 space-y-3">
            {completedQuests.length === 0 ? (
              <p className="text-sm text-slate-500 pl-1">No completed quests yet.</p>
            ) : (
              completedQuests.map((q) => (
                <div
                  key={q.id}
                  className="rounded-xl border border-white/10 bg-white/5 px-5 py-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate mb-0.5">
                        {q.topic}
                      </p>
                      <p className="text-xs text-slate-500">
                        for {q.source_role}
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium
                                       text-emerald-400 bg-emerald-400/10 border border-emerald-400/25
                                       px-2 py-0.5 rounded-full">
                        ✓ Done
                      </span>
                      <p className="text-xs text-slate-600 mt-1">{formatDate(q.completed_at)}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
}
