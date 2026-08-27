"use client";

import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import type { GapAnalysisResponse, CompetencyModel } from "@/lib/api";
import { createQuest } from "@/lib/api";
import { useState } from "react";

// ---------------------------------------------------------------------------
// Level → numeric scale for the radar chart axes.
// Labels (Beginner / Intermediate / Advanced / Expert) are shown in tooltips;
// raw numbers are never exposed to the user.
// ---------------------------------------------------------------------------
const LEVEL_SCALE: Record<string, number> = {
  Beginner: 1,
  Intermediate: 2,
  Advanced: 3,
  Expert: 4,
};

const PRIORITY_ORDER: Record<string, number> = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Low: 3,
};

const PRIORITY_STYLE: Record<string, { dot: string; text: string; bg: string }> = {
  Critical: { dot: "bg-red-400",    text: "text-red-400",    bg: "bg-red-400/10 border-red-400/25" },
  High:     { dot: "bg-orange-400", text: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/25" },
  Medium:   { dot: "bg-yellow-400", text: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/25" },
  Low:      { dot: "bg-slate-400",  text: "text-slate-400",  bg: "bg-slate-400/10 border-slate-400/20" },
};

const READINESS_STYLE: Record<string, { color: string; bg: string }> = {
  "Early Stage":      { color: "text-red-400",     bg: "bg-red-400/10" },
  "Developing":       { color: "text-yellow-400",  bg: "bg-yellow-400/10" },
  "Role Ready":       { color: "text-emerald-400", bg: "bg-emerald-400/10" },
  "Highly Qualified": { color: "text-indigo-400",  bg: "bg-indigo-400/10" },
};

// ---------------------------------------------------------------------------
// Custom radar tooltip — shows original label strings, not numbers
// ---------------------------------------------------------------------------
function CustomTooltip({ active, payload }: { active?: boolean; payload?: { name: string; value: number }[] }) {
  if (!active || !payload?.length) return null;
  const numericToLabel: Record<number, string> = Object.fromEntries(
    Object.entries(LEVEL_SCALE).map(([label, num]) => [num, label])
  );
  return (
    <div className="bg-slate-800 border border-white/10 rounded-lg px-3 py-2 text-xs shadow-xl">
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className={p.name === "Required" ? "text-indigo-400" : "text-emerald-400"}>
            {p.name}:
          </span>
          <span className="text-white font-medium">{numericToLabel[p.value] ?? p.value}</span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// RoadmapItem — single roadmap entry with optional "Start Quest" button
// ---------------------------------------------------------------------------
interface RoadmapItemProps {
  item: { topic: string; priority: string; estimated_weeks: number; justification: string };
  style: { dot: string; text: string; bg: string };
  analysisLogId?: string;
  profileId?: string;
  sourceRole: string;
  onStartQuest?: () => void;
}

function RoadmapItem({ item, style, analysisLogId, profileId, sourceRole, onStartQuest }: RoadmapItemProps) {
  const [starting, setStarting] = useState(false);
  const [started, setStarted] = useState(false);

  async function handleStart() {
    if (!analysisLogId || !profileId) return;
    setStarting(true);
    try {
      await createQuest({
        profile_id: profileId,
        source_analysis_log_id: analysisLogId,
        topic: item.topic,
        source_role: sourceRole,
        priority: item.priority,
        target_weeks: item.estimated_weeks,
        justification: item.justification,
      });
      setStarted(true);
      onStartQuest?.();
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className={`rounded-xl border px-4 py-3.5 ${style.bg}`}>
      <div className="flex items-start justify-between gap-3 mb-1.5">
        <div className="flex items-center gap-2">
          <span className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${style.dot}`} />
          <span className="text-sm font-semibold text-white">{item.topic}</span>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className={`text-xs font-bold uppercase tracking-wide ${style.text}`}>
            {item.priority}
          </span>
          <span className="text-xs text-slate-500 tabular-nums">~{item.estimated_weeks}w</span>
        </div>
      </div>
      <p className="text-xs text-slate-400 leading-relaxed pl-4 mb-2">{item.justification}</p>
      {analysisLogId && (
        <div className="pl-4">
          {started ? (
            <span className="text-xs text-emerald-400">✓ Quest started</span>
          ) : (
            <button
              onClick={handleStart}
              disabled={starting}
              className="text-xs text-indigo-400 hover:text-indigo-300 border border-indigo-500/30
                         hover:border-indigo-400/50 px-2.5 py-1 rounded-lg
                         disabled:opacity-50 transition-all duration-150"
            >
              {starting ? "…" : "Start Quest"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// GapAnalysisView
// ---------------------------------------------------------------------------
interface Props {
  analysis: GapAnalysisResponse;
  jobTitle: string;
  /**
   * The GapAnalysisLog id and profile id — both required to enable
   * "Start Quest" buttons on roadmap items. Optional for call sites
   * that don't need the quest feature (existing call sites compile as-is).
   */
  analysisLogId?: string;
  profileId?: string;
  /** Callback fired after any quest is created, so the Quests tab can refresh. */
  onStartQuest?: () => void;
}

export default function GapAnalysisView({ analysis, jobTitle, analysisLogId, profileId, onStartQuest }: Props) {
  const readinessStyle = READINESS_STYLE[analysis.readiness_band] ?? READINESS_STYLE["Developing"];

  // Build radar chart data — shorten long competency names to fit the chart
  const radarData = analysis.core_competencies.map((c: CompetencyModel) => ({
    competency: c.competency_name.length > 18
      ? c.competency_name.slice(0, 16) + "…"
      : c.competency_name,
    fullName: c.competency_name,
    Required: LEVEL_SCALE[c.required_level] ?? 1,
    Candidate: LEVEL_SCALE[c.candidate_level] ?? 1,
  }));

  // Sort roadmap: Critical → High → Medium → Low
  const sortedRoadmap = [...analysis.learning_roadmap].sort(
    (a, b) => (PRIORITY_ORDER[a.priority] ?? 9) - (PRIORITY_ORDER[b.priority] ?? 9)
  );

  return (
    <div className="space-y-6 mt-8">
      {/* ── Header ── */}
      <div className="bg-white/5 border border-white/10 rounded-2xl px-6 py-5">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-1">
          Gap Analysis · {jobTitle}
        </p>
        <h2 className="text-xl font-bold text-white mb-4">{analysis.target_role}</h2>

        <div className="flex flex-wrap gap-3">
          {/* Readiness band */}
          <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold
                           ${readinessStyle.bg} ${readinessStyle.color}`}>
            <span className="text-lg leading-none">
              {analysis.readiness_band === "Highly Qualified" ? "🏆"
                : analysis.readiness_band === "Role Ready" ? "✅"
                : analysis.readiness_band === "Developing" ? "📈"
                : "🌱"}
            </span>
            {analysis.readiness_band}
          </div>

          {/* Confidence */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm
                           bg-white/5 border border-white/10 text-slate-400">
            <span className="text-xs uppercase tracking-wide font-medium text-slate-500">Confidence</span>
            <span className="text-white font-semibold">{analysis.analysis_confidence}</span>
          </div>
        </div>
      </div>

      {/* ── Radar Chart ── */}
      <div className="bg-white/5 border border-white/10 rounded-2xl px-6 py-5">
        <h3 className="text-sm font-semibold text-slate-300 mb-4">Competency Radar</h3>
        <p className="text-xs text-slate-500 mb-4">
          Hover each axis to see proficiency levels. Blue = required, green = your current level.
        </p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData} margin={{ top: 10, right: 30, bottom: 10, left: 30 }}>
              <PolarGrid stroke="rgba(255,255,255,0.08)" />
              <PolarAngleAxis
                dataKey="competency"
                tick={{ fill: "#94a3b8", fontSize: 11 }}
              />
              <Radar
                name="Required"
                dataKey="Required"
                stroke="#818cf8"
                fill="#818cf8"
                fillOpacity={0.15}
                strokeWidth={2}
              />
              <Radar
                name="Candidate"
                dataKey="Candidate"
                stroke="#34d399"
                fill="#34d399"
                fillOpacity={0.2}
                strokeWidth={2}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend
                formatter={(value) => (
                  <span className="text-xs text-slate-400">{value}</span>
                )}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── Learning Roadmap ── */}
      <div className="bg-white/5 border border-white/10 rounded-2xl px-6 py-5">
        <h3 className="text-sm font-semibold text-slate-300 mb-4">
          Learning Roadmap
          <span className="ml-2 text-xs text-slate-500 font-normal">
            ({sortedRoadmap.length} items · sorted by priority)
          </span>
        </h3>
        <div className="space-y-3">
          {sortedRoadmap.map((item, i) => {
            const style = PRIORITY_STYLE[item.priority] ?? PRIORITY_STYLE["Low"];
            return (
              <RoadmapItem
                key={i}
                item={item}
                style={style}
                analysisLogId={analysisLogId}
                profileId={profileId}
                sourceRole={analysis.target_role}
                onStartQuest={onStartQuest}
              />
            );
          })}
        </div>
      </div>

      {/* ── AI Disclaimer — deliberately prominent ── */}
      <div className="rounded-xl bg-amber-400/8 border border-amber-400/20 px-5 py-4 flex gap-3">
        <span className="text-amber-400 text-lg flex-shrink-0 mt-0.5">⚠</span>
        <p className="text-xs text-amber-300/80 leading-relaxed">
          {analysis.ai_confidence_disclaimer}
        </p>
      </div>
    </div>
  );
}
