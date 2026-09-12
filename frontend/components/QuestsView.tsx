"use client";

/**
 * QuestsView — Phase 8 themed version (card layout v2).
 *
 * Cards are now portrait-oriented in a 2-column grid, matching the reference:
 *   large icon/seal centred at top → divider → bold title → meta → actions.
 *
 * ALL LOGIC IS UNCHANGED from Phase 6. Only styling was modified.
 *
 * Phase 9 hook: the bg-layer div is kept separate for a background-image drop-in.
 */

import { useEffect, useState, useCallback } from "react";
import {
  Scroll, Compass, Star, ChevronRight,
  Clock, Target, Trophy, Flame, AlertTriangle, Loader2,
  BookOpen, CheckCircle2, XCircle, MapPin,
} from "lucide-react";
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

// ─── Theme tokens ─────────────────────────────────────────────────────────────

const Q = {
  boardBg:      "#0c1810",
  cardBg:       "#f5edd8",          // warm parchment
  cardBgAlt:    "#efe6cc",
  cardBgDone:   "#e8f0e8",
  gold:         "#c9a84c",
  goldDark:     "#9a7a2a",
  bronze:       "#a0714a",
  parchment:    "#f5edd8",
  teal:         "#2d6a5a",          // section / board accent

  textHeading:  "#2a1f0e",
  textBody:     "#4a3c28",
  textMuted:    "#8a7a5a",
  textGold:     "#9a7a2a",

  critical: { seal: "#8b1a1a", glow: "#e87a7a55", text: "#8b1a1a", border: "#c45a5a" },
  high:     { seal: "#8b5a1a", glow: "#e8a56a55", text: "#7a4a10", border: "#c49a5a" },
  medium:   { seal: "#7a6a10", glow: "#d4c45a55", text: "#5a4a10", border: "#b4a440" },
  low:      { seal: "#2a5a3a", glow: "#5ab47a55", text: "#1a4a2a", border: "#4a9a6a" },
} as const;

// ─── Priority helpers ─────────────────────────────────────────────────────────

type PriorityKey = "Critical" | "High" | "Medium" | "Low";
type PriorityTokens = { seal: string; glow: string; text: string; border: string };

function priorityTokens(p: string): PriorityTokens {
  const map: Record<PriorityKey, PriorityTokens> = {
    Critical: Q.critical, High: Q.high, Medium: Q.medium, Low: Q.low,
  };
  return map[p as PriorityKey] ?? Q.low;
}

function PriorityIcon({ priority, size = 18 }: { priority: string; size?: number }) {
  if (priority === "Critical") return <Flame size={size} />;
  if (priority === "High")     return <AlertTriangle size={size} />;
  if (priority === "Medium")   return <Target size={size} />;
  return <Star size={size} />;
}

// ─── Large centred wax seal (top of card) ────────────────────────────────────

function LargeWaxSeal({ priority }: { priority: string }) {
  const tok = priorityTokens(priority);
  return (
    <div style={{
      width: 68, height: 68,
      borderRadius: "50%",
      background: `radial-gradient(circle at 35% 30%, ${tok.seal}ff, ${tok.seal}bb)`,
      border: `3px solid ${tok.border}`,
      boxShadow: `0 4px 16px ${tok.glow}, inset 0 1px 3px rgba(255,255,255,0.15)`,
      display: "flex", alignItems: "center", justifyContent: "center",
      margin: "0 auto",
    }}>
      <span style={{ color: "rgba(255,255,255,0.9)" }}>
        <PriorityIcon priority={priority} size={26} />
      </span>
    </div>
  );
}

// ─── Trophy seal for completed ────────────────────────────────────────────────

function TrophySeal() {
  return (
    <div style={{
      width: 68, height: 68, borderRadius: "50%", margin: "0 auto",
      background: "radial-gradient(circle at 35% 30%, #3a6a3a, #1a3a1a)",
      border: "3px solid #4a9a6a",
      boxShadow: "0 4px 16px rgba(74,154,106,0.35), inset 0 1px 3px rgba(255,255,255,0.1)",
      display: "flex", alignItems: "center", justifyContent: "center",
    }}>
      <Trophy size={26} style={{ color: "#a0e0a0" }} />
    </div>
  );
}

// ─── Gold horizontal divider ──────────────────────────────────────────────────

function CardDivider({ color = Q.gold }: { color?: string }) {
  return (
    <div style={{
      width: "60%", height: 2, margin: "0.6rem auto",
      background: `linear-gradient(to right, transparent, ${color}, transparent)`,
      borderRadius: 2,
    }} />
  );
}

// ─── Corner SVG flourish ──────────────────────────────────────────────────────

function Corner({ flip = false, fv = false }: { flip?: boolean; fv?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none"
      style={{
        position: "absolute",
        transform: `${flip ? "scaleX(-1)" : ""} ${fv ? "scaleY(-1)" : ""}`,
        opacity: 0.45,
      }}>
      <path d="M2 14 L2 3 Q2 2 3 2 L14 2" stroke={Q.goldDark} strokeWidth="1.4"
        fill="none" strokeLinecap="round"/>
      <circle cx="2.5" cy="2.5" r="1.2" fill={Q.goldDark} />
    </svg>
  );
}

// ─── Portrait card shell ──────────────────────────────────────────────────────

function PortraitCard({ children, bg = Q.cardBg }: { children: React.ReactNode; bg?: string }) {
  return (
    <div style={{
      position: "relative",
      background: bg,
      border: `2px solid ${Q.gold}55`,
      borderRadius: 16,
      padding: "1.5rem 1.1rem 1rem",
      display: "flex", flexDirection: "column",
      minHeight: 280,
      boxShadow: `0 4px 24px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.4)`,
    }}>
      {/* Corner flourishes */}
      <div style={{ position: "absolute", top: 7, left: 7 }}><Corner /></div>
      <div style={{ position: "absolute", top: 7, right: 7 }}><Corner flip /></div>
      <div style={{ position: "absolute", bottom: 7, left: 7 }}><Corner fv /></div>
      <div style={{ position: "absolute", bottom: 7, right: 7 }}><Corner flip fv /></div>
      {children}
    </div>
  );
}

// ─── Reward placeholder ───────────────────────────────────────────────────────

function RewardPlaceholder() {
  return (
    <div style={{
      display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
      fontSize: "0.62rem", color: Q.textMuted,
      borderTop: `1px dashed ${Q.gold}44`,
      paddingTop: "0.5rem", marginTop: "auto",
    }}>
      <BookOpen size={10} style={{ color: Q.goldDark, opacity: 0.6 }} />
      <span>Reward: <em>Coming soon</em></span>
    </div>
  );
}

// ─── Progress logger ──────────────────────────────────────────────────────────

function ProgressInput({ questId, onSave }: { questId: string; onSave: (q: Quest) => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!note.trim()) return;
    setSaving(true);
    try { const u = await addQuestProgress(questId, note.trim()); onSave(u); setNote(""); setOpen(false); }
    finally { setSaving(false); }
  }

  if (!open) return (
    <button onClick={() => setOpen(true)} style={{
      fontSize: "0.65rem", padding: "0.3rem 0.6rem",
      border: `1px solid ${Q.gold}55`, borderRadius: 6,
      background: "transparent", color: Q.textBody, cursor: "pointer",
    }}>
      📜 Log
    </button>
  );

  return (
    <div style={{ marginTop: "0.5rem", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
      <textarea autoFocus rows={2} value={note} onChange={e => setNote(e.target.value)}
        placeholder="What did you work on?"
        style={{
          width: "100%", padding: "0.4rem 0.6rem",
          background: "rgba(0,0,0,0.07)", border: `1px solid ${Q.gold}44`,
          borderRadius: 6, color: Q.textBody, fontSize: "0.68rem", resize: "none",
          outline: "none", fontFamily: "inherit",
        }} />
      <div style={{ display: "flex", gap: "0.4rem" }}>
        <button onClick={handleSave} disabled={saving || !note.trim()} style={{
          fontSize: "0.65rem", padding: "0.25rem 0.6rem",
          background: Q.gold + "33", border: `1px solid ${Q.gold}`,
          borderRadius: 6, color: Q.textHeading, cursor: "pointer",
          opacity: saving || !note.trim() ? 0.5 : 1,
        }}>
          {saving ? "…" : "Save"}
        </button>
        <button onClick={() => { setOpen(false); setNote(""); }} style={{
          fontSize: "0.65rem", padding: "0.25rem 0.5rem",
          background: "transparent", border: "none", color: Q.textMuted, cursor: "pointer",
        }}>
          Cancel
        </button>
      </div>
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function daysAgo(s: string) {
  const d = Math.floor((Date.now() - new Date(s).getTime()) / 86_400_000);
  return d === 0 ? "today" : d === 1 ? "1 day ago" : `${d} days ago`;
}
function formatDate(s: string | null) {
  if (!s) return "—";
  return new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ─── Active quest portrait card ───────────────────────────────────────────────

function ActiveQuestCard({ quest, onUpdated }: { quest: Quest; onUpdated: (q: Quest) => void }) {
  const [completing, setCompleting] = useState(false);
  const [abandoning, setAbandoning] = useState(false);
  const tok = priorityTokens(quest.priority);

  async function handleComplete() {
    setCompleting(true);
    try { onUpdated(await completeQuest(quest.id)); } finally { setCompleting(false); }
  }
  async function handleAbandon() {
    setAbandoning(true);
    try { onUpdated(await abandonQuest(quest.id)); } finally { setAbandoning(false); }
  }

  return (
    <PortraitCard>
      {/* Top: large seal */}
      <LargeWaxSeal priority={quest.priority} />

      {/* Priority pill */}
      <div style={{ textAlign: "center", marginTop: "0.5rem" }}>
        <span style={{
          fontSize: "0.58rem", fontWeight: 700, letterSpacing: "0.1em",
          textTransform: "uppercase", color: tok.text,
          padding: "0.15rem 0.6rem", borderRadius: 10,
          border: `1px solid ${tok.border}`, background: `${tok.seal}18`,
        }}>
          {quest.priority}
        </span>
      </div>

      {/* Gold divider */}
      <CardDivider />

      {/* Title */}
      <p style={{
        fontFamily: "var(--font-cinzel), Georgia, serif",
        fontSize: "0.85rem", fontWeight: 700,
        color: Q.textHeading, textAlign: "center",
        margin: "0 0 0.3rem", lineHeight: 1.3,
      }}>
        {quest.topic}
      </p>

      {/* Role + meta */}
      <p style={{ fontSize: "0.65rem", color: Q.textMuted, textAlign: "center", margin: "0 0 0.2rem" }}>
        <MapPin size={9} style={{ display: "inline", marginRight: 3 }} />
        {quest.source_role}
      </p>
      <div style={{
        display: "flex", justifyContent: "center", gap: "0.75rem",
        fontSize: "0.62rem", color: Q.textMuted, marginBottom: "0.6rem",
      }}>
        <span><Clock size={9} style={{ display: "inline", marginRight: 2 }} />{daysAgo(quest.started_at)}</span>
        <span><Target size={9} style={{ display: "inline", marginRight: 2 }} />{quest.target_weeks}w</span>
      </div>

      {/* Progress notes (last 2) */}
      {quest.progress_notes.length > 0 && (
        <div style={{
          borderLeft: `2px solid ${Q.gold}44`, paddingLeft: "0.5rem",
          marginBottom: "0.6rem", display: "flex", flexDirection: "column", gap: "0.2rem",
        }}>
          {quest.progress_notes.slice(-2).map((n, i) => (
            <p key={i} style={{ fontSize: "0.62rem", color: Q.textBody, margin: 0, lineHeight: 1.4 }}>
              <span style={{ color: Q.textMuted }}>{new Date(n.timestamp).toLocaleDateString()} – </span>
              {n.note}
            </p>
          ))}
          {quest.progress_notes.length > 2 && (
            <p style={{ fontSize: "0.58rem", color: Q.textMuted, margin: 0 }}>
              +{quest.progress_notes.length - 2} more
            </p>
          )}
        </div>
      )}

      {/* Spacer pushes actions to bottom */}
      <div style={{ flex: 1 }} />

      {/* Action buttons */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginBottom: "0.6rem", justifyContent: "center" }}>
        <ProgressInput questId={quest.id} onSave={onUpdated} />
        <button onClick={handleComplete} disabled={completing} style={{
          fontSize: "0.65rem", padding: "0.3rem 0.6rem",
          border: "1px solid #4a9a6a88", borderRadius: 6,
          background: "#4a9a6a18", color: "#2a6a3a",
          cursor: "pointer", opacity: completing ? 0.5 : 1,
          display: "flex", alignItems: "center", gap: 3,
        }}>
          <CheckCircle2 size={10} />{completing ? "…" : "Complete"}
        </button>
        <button onClick={handleAbandon} disabled={abandoning} style={{
          fontSize: "0.65rem", padding: "0.3rem 0.5rem",
          background: "transparent", border: "none",
          color: Q.textMuted, cursor: "pointer", opacity: abandoning ? 0.5 : 1,
          display: "flex", alignItems: "center", gap: 3,
        }}>
          <XCircle size={10} />{abandoning ? "…" : "Abandon"}
        </button>
      </div>

      <RewardPlaceholder />
    </PortraitCard>
  );
}

// ─── Recommended quest portrait card ─────────────────────────────────────────

function RecommendedQuestCard({
  item, profileId, onStarted,
}: { item: RecommendedQuestItem; profileId: string; onStarted: (q: Quest) => void }) {
  const [starting, setStarting] = useState(false);
  const tok = priorityTokens(item.priority);

  async function handleStart() {
    setStarting(true);
    try {
      const quest = await createQuest({
        profile_id: profileId,
        source_analysis_log_id: item.source_analysis_log_id,
        topic: item.topic, source_role: item.source_role,
        priority: item.priority, target_weeks: item.target_weeks,
        justification: item.justification,
      });
      onStarted(quest);
    } finally { setStarting(false); }
  }

  return (
    <PortraitCard bg={Q.cardBgAlt}>
      {/* Compass icon at top instead of wax seal for recommended */}
      <div style={{
        width: 68, height: 68, borderRadius: "50%", margin: "0 auto",
        background: `radial-gradient(circle at 35% 30%, ${Q.teal}dd, ${Q.teal}88)`,
        border: `3px solid ${Q.gold}88`,
        boxShadow: `0 4px 16px ${Q.gold}33, inset 0 1px 3px rgba(255,255,255,0.15)`,
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        <Compass size={28} style={{ color: Q.parchment }} />
      </div>

      {/* Priority pill */}
      <div style={{ textAlign: "center", marginTop: "0.5rem" }}>
        <span style={{
          fontSize: "0.58rem", fontWeight: 700, letterSpacing: "0.1em",
          textTransform: "uppercase", color: tok.text,
          padding: "0.15rem 0.6rem", borderRadius: 10,
          border: `1px solid ${tok.border}`, background: `${tok.seal}18`,
        }}>
          {item.priority}
        </span>
        <span style={{ fontSize: "0.6rem", color: Q.textMuted, marginLeft: "0.4rem" }}>
          ~{item.target_weeks}w
        </span>
      </div>

      <CardDivider />

      {/* Title */}
      <p style={{
        fontFamily: "var(--font-cinzel), Georgia, serif",
        fontSize: "0.85rem", fontWeight: 700,
        color: Q.textHeading, textAlign: "center",
        margin: "0 0 0.3rem", lineHeight: 1.3,
      }}>
        {item.topic}
      </p>

      {/* Source role */}
      <p style={{ fontSize: "0.65rem", color: Q.textMuted, textAlign: "center", margin: "0 0 0.5rem" }}>
        <MapPin size={9} style={{ display: "inline", marginRight: 3 }} />
        {item.source_role}
      </p>

      {/* Justification */}
      <p style={{
        fontSize: "0.68rem", color: Q.textBody, lineHeight: 1.5,
        textAlign: "center", margin: "0 0 0.75rem",
      }}>
        {item.justification}
      </p>

      <div style={{ flex: 1 }} />

      {/* Accept button */}
      <button onClick={handleStart} disabled={starting} style={{
        width: "100%", padding: "0.5rem",
        background: `linear-gradient(135deg, ${Q.teal}cc, ${Q.teal}88)`,
        border: `1px solid ${Q.gold}88`,
        borderRadius: 8, color: Q.parchment, cursor: "pointer",
        fontFamily: "var(--font-cinzel), Georgia, serif",
        fontSize: "0.72rem", fontWeight: 600, letterSpacing: "0.05em",
        opacity: starting ? 0.6 : 1,
        display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
        marginBottom: "0.6rem",
      }}>
        <Scroll size={12} style={{ color: Q.gold }} />
        {starting ? "Starting…" : "Accept Quest"}
      </button>

      <RewardPlaceholder />
    </PortraitCard>
  );
}

// ─── Completed quest portrait card ───────────────────────────────────────────

function CompletedQuestCard({ quest }: { quest: Quest }) {
  return (
    <PortraitCard bg={Q.cardBgDone}>
      <TrophySeal />

      <div style={{ textAlign: "center", marginTop: "0.5rem" }}>
        <span style={{
          fontSize: "0.58rem", fontWeight: 700, letterSpacing: "0.08em",
          textTransform: "uppercase", color: "#2a6a3a",
          padding: "0.15rem 0.6rem", borderRadius: 10,
          border: "1px solid #4a9a6a66", background: "#4a9a6a18",
          display: "inline-flex", alignItems: "center", gap: 3,
        }}>
          <CheckCircle2 size={9} /> Done
        </span>
      </div>

      <CardDivider color="#4a9a6a" />

      <p style={{
        fontFamily: "var(--font-cinzel), Georgia, serif",
        fontSize: "0.85rem", fontWeight: 700,
        color: Q.textHeading, textAlign: "center",
        margin: "0 0 0.3rem", lineHeight: 1.3,
      }}>
        {quest.topic}
      </p>

      <p style={{ fontSize: "0.65rem", color: Q.textMuted, textAlign: "center", margin: "0 0 0.2rem" }}>
        <MapPin size={9} style={{ display: "inline", marginRight: 3 }} />
        {quest.source_role}
      </p>

      <p style={{
        fontSize: "0.62rem", color: Q.textMuted, textAlign: "center",
        marginTop: "0.3rem",
      }}>
        Completed {formatDate(quest.completed_at)}
      </p>

      <div style={{ flex: 1 }} />
      <RewardPlaceholder />
    </PortraitCard>
  );
}

// ─── 2-column card grid ───────────────────────────────────────────────────────

function CardGrid({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      display: "grid",
      gridTemplateColumns: "repeat(3, 1fr)",
      gap: "1.25rem",
    }}>
      {children}
    </div>
  );
}

// ─── Empty state (full width) ─────────────────────────────────────────────────

function EmptyState({ text }: { text: string }) {
  return (
    <div style={{
      gridColumn: "1 / -1",
      background: Q.gold + "12",
      border: `1px dashed ${Q.gold}44`,
      borderRadius: 12, padding: "1.75rem",
      textAlign: "center",
      fontFamily: "var(--font-cinzel), Georgia, serif",
      fontSize: "0.78rem", color: Q.textMuted,
    }}>
      {text}
    </div>
  );
}

// ─── Section heading ──────────────────────────────────────────────────────────

function SectionHeading({ icon, title, subtitle }: {
  icon: React.ReactNode; title: string; subtitle?: string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.75rem" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
        <span style={{ color: Q.gold, display: "flex" }}>{icon}</span>
        <h2 style={{
          fontFamily: "var(--font-cinzel), Georgia, serif",
          fontSize: "1rem", fontWeight: 700,
          color: "#e8dcc8", letterSpacing: "0.05em", margin: 0,
        }}>
          {title}
        </h2>
      </div>
      {subtitle && <span style={{ fontSize: "0.67rem", color: "#6b7f6a" }}>{subtitle}</span>}
    </div>
  );
}

function GoldDivider() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "0 0 1.1rem" }}>
      <div style={{ flex: 1, height: 1, background: "linear-gradient(to right, transparent, rgba(201,168,76,0.3))" }} />
      <span style={{ color: "#c9a84c", fontSize: 10 }}>✦</span>
      <div style={{ flex: 1, height: 1, background: "linear-gradient(to left, transparent, rgba(201,168,76,0.3))" }} />
    </div>
  );
}



// ─── Main QuestsView ─────────────────────────────────────────────────────────

interface Props { profileId: string; }

export default function QuestsView({ profileId }: Props) {
  const [activeQuests, setActiveQuests] = useState<Quest[]>([]);
  const [recommended, setRecommended] = useState<RecommendedQuestItem[]>([]);
  const [completedQuests, setCompletedQuests] = useState<Quest[]>([]);
  const [showCompleted, setShowCompleted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [active, recs, completed] = await Promise.all([
        getActiveQuests(profileId),
        getRecommendedQuests(profileId),
        getCompletedQuests(profileId),
      ]);
      setActiveQuests(active); setRecommended(recs); setCompletedQuests(completed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load quests.");
    } finally { setLoading(false); }
  }, [profileId]);

  useEffect(() => { load(); }, [load]);

  function handleQuestUpdated(updated: Quest) {
    if (updated.status === "active") {
      setActiveQuests(prev => prev.map(q => q.id === updated.id ? updated : q));
    } else {
      setActiveQuests(prev => prev.filter(q => q.id !== updated.id));
      if (updated.status === "completed") setCompletedQuests(prev => [updated, ...prev]);
      getRecommendedQuests(profileId).then(setRecommended).catch(() => {});
    }
  }

  function handleQuestStarted(quest: Quest) {
    setActiveQuests(prev => [...prev, quest]);
    setRecommended(prev => prev.filter(r => r.topic.toLowerCase() !== quest.topic.toLowerCase()));
  }

  // Loading
  if (loading) {
    return (
      <div style={{
        display: "flex", flexDirection: "column", alignItems: "center",
        justifyContent: "center", padding: "5rem 0", gap: "0.75rem",
      }}>
        <Loader2 size={28} style={{ color: "#c9a84c", animation: "spin 1s linear infinite" }} />
        <p style={{ fontFamily: "var(--font-cinzel), Georgia, serif", fontSize: "0.82rem", color: "#6b7f6a" }}>
          Consulting the quest board…
        </p>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // Error
  if (error) {
    return (
      <div style={{
        background: "rgba(139,26,26,0.12)", border: "1px solid rgba(139,26,26,0.4)",
        borderRadius: 12, padding: "1rem 1.25rem",
        display: "flex", alignItems: "flex-start", gap: "0.75rem",
      }}>
        <XCircle size={18} style={{ color: "#e87a7a", flexShrink: 0 }} />
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: "0.85rem", fontWeight: 600, color: "#e87a7a", margin: 0 }}>Failed to load quests</p>
          <p style={{ fontSize: "0.72rem", color: "rgba(232,122,122,0.7)", marginTop: 4 }}>{error}</p>
        </div>
        <button onClick={load} style={{
          fontSize: "0.72rem", padding: "0.35rem 0.8rem",
          border: "1px solid rgba(139,26,26,0.5)", borderRadius: 8,
          background: "transparent", color: "#e87a7a", cursor: "pointer",
        }}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div style={{ position: "relative", minHeight: "60vh" }}>
      {/* Phase 9 hook — background layer (solid radial for now, image goes here) */}
      <div style={{
        position: "absolute", inset: "-1.5rem",
        background: "radial-gradient(ellipse at 50% 0%, rgba(20,50,25,0.55) 0%, transparent 70%)",
        pointerEvents: "none", zIndex: 0,
      }} />

      <div style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", gap: "2.25rem" }}>

        {/* Board title */}
        <div style={{ textAlign: "center" }}>
          <h1 style={{
            fontFamily: "var(--font-cinzel), Georgia, serif",
            fontSize: "1.35rem", fontWeight: 700,
            color: "#e8dcc8", letterSpacing: "0.08em", margin: 0,
            textShadow: "0 0 20px rgba(201,168,76,0.3)",
          }}>
            ⚔ Quest Board ⚔
          </h1>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: "0.5rem" }}>
            <div style={{ flex: 1, height: 1, background: "linear-gradient(to right, transparent, rgba(201,168,76,0.35))" }} />
            <span style={{ color: "#c9a84c", fontSize: 10 }}>✦ ✦ ✦</span>
            <div style={{ flex: 1, height: 1, background: "linear-gradient(to left, transparent, rgba(201,168,76,0.35))" }} />
          </div>
        </div>

        {/* ── Active Quests ───────────────────────────────────────────── */}
        <section>
          <SectionHeading icon={<Scroll size={17} />} title="Active Quests" />
          <GoldDivider />
          <CardGrid>
            {activeQuests.length === 0
              ? <EmptyState text="No active quests yet — accept one from the recommendations below." />
              : activeQuests.map(q => (
                <ActiveQuestCard key={q.id} quest={q} onUpdated={handleQuestUpdated} />
              ))
            }
          </CardGrid>
        </section>

        {/* ── Recommended ─────────────────────────────────────────────── */}
        <section>
          <SectionHeading
            icon={<Compass size={17} />}
            title="Recommended Quests"
            subtitle="From your last 3 analyses · deduped by topic"
          />
          <GoldDivider />
          <CardGrid>
            {recommended.length === 0
              ? <EmptyState text={
                  activeQuests.length > 0
                    ? "All recommended topics are already active or completed."
                    : "Run a gap analysis first to generate quest recommendations."
                } />
              : recommended.map(item => (
                <RecommendedQuestCard
                  key={`${item.source_analysis_log_id}-${item.topic}`}
                  item={item} profileId={profileId} onStarted={handleQuestStarted}
                />
              ))
            }
          </CardGrid>
        </section>

        {/* ── Completed (toggle) ───────────────────────────────────────── */}
        <section>
          <button
            onClick={() => setShowCompleted(v => !v)}
            style={{
              display: "flex", alignItems: "center", gap: "0.5rem",
              background: "transparent", border: "none", cursor: "pointer",
              fontFamily: "var(--font-cinzel), Georgia, serif",
              fontSize: "0.88rem", letterSpacing: "0.04em",
              color: showCompleted ? "#e8dcc8" : "#6b7f6a",
            }}
          >
            <Trophy size={16} style={{ color: "#c9a84c" }} />
            {showCompleted ? "Hide" : "View"} Completed Quests
            {completedQuests.length > 0 && (
              <span style={{
                fontSize: "0.62rem", color: "#c9a84c",
                background: "rgba(201,168,76,0.12)", border: "1px solid rgba(201,168,76,0.3)",
                borderRadius: 10, padding: "0.1rem 0.45rem",
              }}>
                {completedQuests.length}
              </span>
            )}
            <ChevronRight size={14} style={{
              color: "#6b7f6a",
              transform: showCompleted ? "rotate(90deg)" : "none",
              transition: "transform 0.2s",
            }} />
          </button>

          {showCompleted && (
            <div style={{ marginTop: "1rem" }}>
              <GoldDivider />
              <CardGrid>
                {completedQuests.length === 0
                  ? <EmptyState text="No completed quests yet." />
                  : completedQuests.map(q => <CompletedQuestCard key={q.id} quest={q} />)
                }
              </CardGrid>
            </div>
          )}
        </section>

      </div>
    </div>
  );
}
