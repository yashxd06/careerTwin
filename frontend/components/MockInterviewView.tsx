"use client";

/**
 * MockInterviewView — self-contained mock interview flow.
 *
 * State machine:
 *   skill_input → (resume_prompt?) → generating → question_flow → grading → results
 *
 * NO general chat box. No correctness hints during the test.
 * Back-navigation allowed to edit answers (they are auto-saved).
 */

import { useState, useEffect, useCallback, useRef } from "react";
import {
  generateInterview,
  getInProgressAttempt,
  updateAttemptState,
  submitAttempt,
  discardAttempt,
  getPastScores,
  type MockInterviewAttempt,
  type InterviewQuestion,
  type GradingResponse,
  type GradingResultItem,
  type PastScoreItem,
} from "@/lib/api";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type FlowStep =
  | "skill_input"
  | "resume_prompt"
  | "generating"
  | "question_flow"
  | "grading"
  | "results";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function scoreColor(score: number, total: number): string {
  const pct = score / total;
  if (pct >= 0.8) return "text-emerald-400";
  if (pct >= 0.5) return "text-amber-400";
  return "text-red-400";
}

function scoreRingColor(score: number, total: number): string {
  const pct = score / total;
  if (pct >= 0.8) return "stroke-emerald-400";
  if (pct >= 0.5) return "stroke-amber-400";
  return "stroke-red-400";
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function capitalizeSkill(str: string): string {
  if (!str) return "";
  return str
    .split(" ")
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : ""))
    .join(" ");
}

function formatQuestionType(type: string): string {
  switch (type) {
    case "mcq":
      return "Multiple Choice";
    case "code_mcq":
      return "Code Multiple Choice";
    case "fill_blank":
      return "Fill in the Blanks";
    case "code_fill_blank":
      return "Code Fill in the Blanks";
    default:
      return type.replace(/_/g, " ");
  }
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

/** Spinning loader used during generation and grading steps */
function LoadingSpinner({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-6 py-20">
      <div className="relative w-16 h-16">
        <div className="absolute inset-0 rounded-full border-2 border-violet-500/20" />
        <div className="absolute inset-0 rounded-full border-2 border-violet-400 border-t-transparent animate-spin" />
        <span className="absolute inset-0 flex items-center justify-center text-2xl">🧠</span>
      </div>
      <p className="text-sm font-medium text-violet-300">{label}</p>
      <div className="flex gap-1.5">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-bounce"
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </div>
    </div>
  );
}

/** Inline error banner */
function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-5 py-4 flex items-start gap-3">
      <span className="text-red-400 text-lg flex-shrink-0">✕</span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-red-400">Something went wrong</p>
        <p className="text-xs text-red-400/70 mt-1 break-words">{message}</p>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="flex-shrink-0 text-xs text-red-400 hover:text-white border
                     border-red-500/30 hover:border-red-400 px-3 py-1.5 rounded-lg
                     transition-all duration-150"
        >
          Retry
        </button>
      )}
    </div>
  );
}

/** Code snippet display */
function CodeBlock({ code }: { code: string }) {
  return (
    <pre className="mt-3 rounded-lg bg-slate-950 border border-white/10 px-4 py-3
                    overflow-x-auto text-xs font-mono text-slate-300 leading-relaxed">
      <code>{code}</code>
    </pre>
  );
}

// ---------------------------------------------------------------------------
// Results screen sub-component
// ---------------------------------------------------------------------------

function ResultsScreen({
  grading,
  questions,
  skill,
  difficulty,
  onRestart,
}: {
  grading: GradingResponse;
  questions: InterviewQuestion[];
  skill: string;
  difficulty: "beginner" | "intermediate" | "pro";
  onRestart: () => void;
}) {
  const total = questions.length;
  const pct = grading.totalScore / total;
  const circumference = 2 * Math.PI * 44; // r=44
  const offset = circumference * (1 - pct);

  const difficultyMeta = {
    beginner:     { label: "Beginner",     color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" },
    intermediate: { label: "Intermediate",  color: "text-amber-400 bg-amber-500/10 border-amber-500/20" },
    pro:          { label: "Pro",           color: "text-red-400 bg-red-500/10 border-red-500/20" },
  };
  const diffMeta = difficultyMeta[difficulty];

  const resultMap = new Map<string, GradingResultItem>(
    grading.results.map((r) => [r.id, r])
  );

  return (
    <div className="space-y-8">
      {/* Score ring */}
      <div className="rounded-2xl bg-white/5 border border-white/10 px-6 py-8
                      flex flex-col items-center gap-3 text-center">
        <div className="flex items-center gap-2 flex-wrap justify-center">
          <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">
            Mock Interview — {capitalizeSkill(skill)}
          </p>
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${diffMeta.color}`}>
            {diffMeta.label}
          </span>
        </div>
        <div className="relative w-28 h-28 my-2">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="44" fill="none" strokeWidth="8"
              className="stroke-white/5" />
            <circle
              cx="50" cy="50" r="44" fill="none" strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              className={`${scoreRingColor(grading.totalScore, total)} transition-all duration-700`}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`text-3xl font-bold ${scoreColor(grading.totalScore, total)}`}>
              {grading.totalScore}
            </span>
            <span className="text-xs text-slate-500">/ {total}</span>
          </div>
        </div>
        <p className="text-sm text-slate-400">
          {pct >= 0.8 ? "Excellent work! 🎉" : pct >= 0.5 ? "Good effort — keep practicing!" : "Keep studying — you'll get there!"}
        </p>
      </div>

      {/* Per-question breakdown */}
      <div className="space-y-3">
        <h2 className="text-xs uppercase tracking-widest text-slate-500 font-medium px-1">
          Question Breakdown
        </h2>
        {questions.map((q, idx) => {
          const res = resultMap.get(q.id);
          const correct = res?.isCorrect ?? false;
          return (
            <div
              key={q.id}
              className={`rounded-xl border px-5 py-4 space-y-2
                ${correct
                  ? "bg-emerald-500/5 border-emerald-500/20"
                  : "bg-red-500/5 border-red-500/20"
                }`}
            >
              {/* Question header */}
              <div className="flex items-start gap-3">
                <span className={`mt-0.5 flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold
                  ${correct ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400"}`}>
                  {correct ? "✓" : "✗"}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-slate-500 mb-0.5">Q{idx + 1} · {formatQuestionType(q.type)}</p>
                  <p className="text-sm text-white font-medium leading-snug">{q.prompt}</p>
                  {q.codeSnippet && <CodeBlock code={q.codeSnippet} />}
                </div>
              </div>

              {/* Answer comparison */}
              <div className="ml-8 space-y-1.5 text-xs">
                <div className="flex gap-2">
                  <span className="text-slate-500 w-28 flex-shrink-0">Your answer:</span>
                  <span className={correct ? "text-emerald-300" : "text-red-300"}>
                    {res?.userAnswer || <span className="italic text-slate-600">No answer</span>}
                  </span>
                </div>
                {!correct && (
                  <div className="flex gap-2">
                    <span className="text-slate-500 w-28 flex-shrink-0">Correct answer:</span>
                    <span className="text-emerald-300">{res?.correctAnswer}</span>
                  </div>
                )}
                {!correct && res?.explanation && (
                  <div className="flex gap-2 mt-1">
                    <span className="text-slate-500 w-28 flex-shrink-0">Explanation:</span>
                    <span className="text-slate-400">{res.explanation}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* CTA */}
      <button
        onClick={onRestart}
        className="w-full py-3 rounded-xl bg-violet-600 hover:bg-violet-500
                   text-sm font-semibold text-white transition-all duration-150
                   active:scale-[0.98]"
      >
        Try Another Skill →
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function MockInterviewView({ profileId }: { profileId: string }) {
  // ── Flow state ──
  const [step, setStep] = useState<FlowStep>("skill_input");
  const [skill, setSkill] = useState("");
  const [difficulty, setDifficulty] = useState<"beginner" | "intermediate" | "pro" | null>(null);
  const [numQuestions, setNumQuestions] = useState<number | null>(null);
  const [skillError, setSkillError] = useState<string | null>(null);
  const [difficultyError, setDifficultyError] = useState<string | null>(null);
  const [numQError, setNumQError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  // ── In-progress / resume ──
  const [resumeAttempt, setResumeAttempt] = useState<MockInterviewAttempt | null>(null);

  // ── Active attempt ──
  const [attempt, setAttempt] = useState<MockInterviewAttempt | null>(null);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentIdx, setCurrentIdx] = useState(0);

  // ── Results ──
  const [grading, setGrading] = useState<GradingResponse | null>(null);

  // ── Past scores ──
  const [pastScores, setPastScores] = useState<PastScoreItem[]>([]);
  const [pastScoresLoading, setPastScoresLoading] = useState(true);

  // ── Debounce state PATCH ──
  const savingRef = useRef(false);
  const pendingSave = useRef<{ answers: Record<string, string>; idx: number } | null>(null);

  // ---------------------------------------------------------------------------
  // On mount: load past scores + check for in-progress attempt
  // ---------------------------------------------------------------------------
  useEffect(() => {
    async function init() {
      try {
        const [scores, inProgress] = await Promise.all([
          getPastScores(profileId),
          getInProgressAttempt(profileId),
        ]);
        setPastScores(scores);
        if (inProgress) {
          setResumeAttempt(inProgress);
          setStep("resume_prompt");
        }
      } catch {
        // non-critical — don't block the UI
      } finally {
        setPastScoresLoading(false);
      }
    }
    void init();
  }, [profileId]);

  // ---------------------------------------------------------------------------
  // Persist answers + index to backend (debounced via savingRef)
  // ---------------------------------------------------------------------------
  const persistState = useCallback(
    async (attemptId: string, ans: Record<string, string>, idx: number) => {
      if (savingRef.current) {
        pendingSave.current = { answers: ans, idx };
        return;
      }
      savingRef.current = true;
      try {
        await updateAttemptState(attemptId, ans, idx);
      } catch {
        // Silent — not critical; user can still continue
      } finally {
        savingRef.current = false;
        if (pendingSave.current) {
          const { answers: pa, idx: pi } = pendingSave.current;
          pendingSave.current = null;
          void persistState(attemptId, pa, pi);
        }
      }
    },
    []
  );

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------

  async function handleGenerate() {
    const trimmed = skill.trim();
    let hasError = false;
    if (!trimmed) {
      setSkillError("Please enter a skill name.");
      hasError = true;
    } else {
      setSkillError(null);
    }
    if (!difficulty) {
      setDifficultyError("Please select a difficulty level.");
      hasError = true;
    } else {
      setDifficultyError(null);
    }
    if (!numQuestions) {
      setNumQError("Please select how many questions.");
      hasError = true;
    } else {
      setNumQError(null);
    }
    if (hasError) return;
    setGeneralError(null);
    setStep("generating");
    try {
      const newAttempt = await generateInterview(profileId, trimmed, difficulty!, numQuestions!);
      setAttempt(newAttempt);
      setQuestions(newAttempt.questions ?? []);
      setAnswers({});
      setCurrentIdx(0);
      setStep("question_flow");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // 422 = invalid skill — show inline error on skill input step
      if (msg.includes("422")) {
        const match = msg.match(/: ({.*})/);
        let detail = `'${trimmed}' is not a valid skill — try something like 'Python', 'Math', or 'System Design'.`;
        if (match) {
          try {
            const parsed = JSON.parse(match[1]);
            if (parsed.detail) detail = parsed.detail;
          } catch { /* ignore */ }
        }
        setSkillError(detail);
        setStep("skill_input");
      } else {
        setGeneralError(msg);
        setStep("skill_input");
      }
    }
  }

  async function handleResume() {
    if (!resumeAttempt) return;
    setAttempt(resumeAttempt);
    setQuestions(resumeAttempt.questions ?? []);
    setAnswers(resumeAttempt.answers ?? {});
    setCurrentIdx(resumeAttempt.current_question_index);
    setSkill(resumeAttempt.skill);
    setResumeAttempt(null);
    setStep("question_flow");
  }

  async function handleDiscard() {
    if (!resumeAttempt) return;
    try {
      await discardAttempt(resumeAttempt.id);
    } catch { /* ignore */ }
    setResumeAttempt(null);
    setStep("skill_input");
  }

  function handleAnswerChange(qId: string, value: string) {
    const updated = { ...answers, [qId]: value };
    setAnswers(updated);
    if (attempt) {
      void persistState(attempt.id, updated, currentIdx);
    }
  }

  function handleNext() {
    const nextIdx = currentIdx + 1;
    setCurrentIdx(nextIdx);
    if (attempt) {
      void persistState(attempt.id, answers, nextIdx);
    }
  }

  function handleBack() {
    const prevIdx = currentIdx - 1;
    setCurrentIdx(prevIdx);
    if (attempt) {
      void persistState(attempt.id, answers, prevIdx);
    }
  }

  async function handleSubmit() {
    if (!attempt) return;
    setStep("grading");
    try {
      // Final state persist before grading
      await updateAttemptState(attempt.id, answers, currentIdx);
      const result = await submitAttempt(attempt.id);
      setGrading(result);
      // Refresh past scores
      const scores = await getPastScores(profileId);
      setPastScores(scores);
      setStep("results");
    } catch (err) {
      setGeneralError(err instanceof Error ? err.message : "Grading failed. Please try again.");
      setStep("question_flow");
    }
  }

  function handleRestart() {
    setStep("skill_input");
    setSkill("");
    setDifficulty(null);
    setNumQuestions(null);
    setSkillError(null);
    setDifficultyError(null);
    setNumQError(null);
    setGeneralError(null);
    setAttempt(null);
    setQuestions([]);
    setAnswers({});
    setCurrentIdx(0);
    setGrading(null);
  }

  // ---------------------------------------------------------------------------
  // Render: question flow
  // ---------------------------------------------------------------------------

  const currentQ: InterviewQuestion | undefined = questions[currentIdx];
  const isLastQuestion = currentIdx === questions.length - 1;
  const answeredCount = Object.keys(answers).length;

  // ---------------------------------------------------------------------------
  // UI
  // ---------------------------------------------------------------------------

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div>
        <div className="flex items-center gap-2 mb-1">
          <span className="text-lg">🎯</span>
          <h1 className="text-xl font-bold text-white">Mock Interview</h1>
        </div>
        {step === "skill_input" && (
          <p className="text-xs text-slate-500">
            Test your skills with AI-generated questions. Choose your length and difficulty, with no hints until submission.
          </p>
        )}
      </div>

      {/* ── General error ── */}
      {generalError && (
        <ErrorBanner message={generalError} onRetry={() => setGeneralError(null)} />
      )}

      {/* ════════════════════════════════════════════════════
          STEP: skill_input
      ════════════════════════════════════════════════════ */}
      {step === "skill_input" && (
        <div className="space-y-6">
          {/* Skill input card */}
          <div className="rounded-2xl bg-white/5 border border-white/10 px-6 py-6 space-y-4">
            <h2 className="text-sm font-semibold text-white">What skill do you want to be tested on?</h2>
            <div className="space-y-2">
              <input
                id="skill-input"
                type="text"
                value={skill}
                onChange={(e) => {
                  setSkill(e.target.value);
                  if (skillError) setSkillError(null);
                }}
                onKeyDown={(e) => e.key === "Enter" && handleGenerate()}
                placeholder="e.g. React, SQL, System Design, Public Speaking…"
                className={`w-full bg-slate-900 border rounded-xl px-4 py-3 text-sm text-white
                           placeholder:text-slate-600 outline-none transition-all duration-150
                           focus:ring-2 focus:ring-violet-500/50
                           ${skillError ? "border-red-500/60" : "border-white/10 focus:border-violet-500/50"}`}
              />
              {skillError && (
                <p className="text-xs text-red-400 leading-snug">{skillError}</p>
              )}
            </div>

            {/* Difficulty selector */}
            <div className="space-y-2">
              <label className={`text-xs font-medium ${difficultyError ? "text-red-400" : "text-slate-400"}`} htmlFor="difficulty-select">
                Difficulty level{difficultyError && <span className="ml-2 font-normal">{difficultyError}</span>}
              </label>
              <div className={`grid grid-cols-3 gap-2 rounded-xl p-0.5 ${difficultyError ? "ring-1 ring-red-500/40" : ""}`}>
                {([
                  { value: "beginner",     label: "Beginner",     hint: "Fundamentals & basics",          icon: "🌱" },
                  { value: "intermediate", label: "Intermediate",  hint: "Practical application",          icon: "⚡" },
                  { value: "pro",          label: "Pro",           hint: "Deep internals & edge cases",     icon: "🔥" },
                ] as const).map(({ value, label, hint, icon }) => (
                  <button
                    key={value}
                    id={`difficulty-${value}`}
                    type="button"
                    onClick={() => { setDifficulty(value); setDifficultyError(null); }}
                    className={`flex flex-col items-center gap-1 px-3 py-3 rounded-xl border text-center
                               transition-all duration-150 cursor-pointer
                               ${
                                 difficulty === value
                                   ? "bg-violet-500/20 border-violet-500/60 shadow-[0_0_12px_rgba(139,92,246,0.2)]"
                                   : "bg-white/3 border-white/8 hover:bg-white/8 hover:border-white/15"
                               }`}
                  >
                    <span className="text-base leading-none">{icon}</span>
                    <span className={`text-xs font-semibold ${
                      difficulty === value ? "text-violet-300" : "text-slate-300"
                    }`}>{label}</span>
                    <span className="text-[10px] leading-tight text-slate-500">{hint}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Number of questions selector */}
            <div className="space-y-2">
              <label className={`text-xs font-medium ${numQError ? "text-red-400" : "text-slate-400"}`}>
                Number of questions{numQError && <span className="ml-2 font-normal">{numQError}</span>}
              </label>
              <div className={`grid grid-cols-4 gap-2 rounded-xl p-0.5 ${numQError ? "ring-1 ring-red-500/40" : ""}`}>
                {[3, 5, 10, 15].map((count) => (
                  <button
                    key={count}
                    id={`num-questions-${count}`}
                    type="button"
                    onClick={() => { setNumQuestions(count); setNumQError(null); }}
                    className={`px-3 py-2.5 rounded-xl border text-center font-medium text-xs
                               transition-all duration-150 cursor-pointer ${
                                 numQuestions === count
                                   ? "bg-violet-500/20 border-violet-500/60 text-violet-300 shadow-[0_0_12px_rgba(139,92,246,0.2)]"
                                   : "bg-white/3 border-white/8 text-slate-300 hover:bg-white/8 hover:border-white/15"
                               }`}
                  >
                    {count} Qs
                  </button>
                ))}
              </div>
            </div>

            <button
              id="start-test-btn"
              onClick={handleGenerate}
              disabled={!skill.trim()}
              className="w-full py-3 rounded-xl bg-violet-600 hover:bg-violet-500
                         text-sm font-semibold text-white transition-all duration-150
                         disabled:opacity-40 disabled:cursor-not-allowed
                         active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-violet-500"
            >
              {numQuestions ? `Generate ${numQuestions} Questions →` : "Generate Questions →"}
            </button>
          </div>

          {/* Past Scores section */}
          {!pastScoresLoading && pastScores.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs uppercase tracking-widest text-slate-500 font-medium px-1">
                Past Scores
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {pastScores.map((ps) => (
                  <button
                    key={ps.skill}
                    onClick={() => setSkill(capitalizeSkill(ps.skill))}
                    className="rounded-xl bg-white/5 border border-white/10 px-4 py-3
                               text-left hover:bg-white/8 hover:border-violet-500/30
                               transition-all duration-150 group"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{capitalizeSkill(ps.skill)}</p>
                      </div>
                      <span className={`text-lg font-bold flex-shrink-0 ${scoreColor(ps.score, ps.total_questions || 10)}`}>
                        {ps.score}/{ps.total_questions || 10}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-600 px-1">Click a skill to test it again.</p>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════
          STEP: resume_prompt
      ════════════════════════════════════════════════════ */}
      {step === "resume_prompt" && resumeAttempt && (
        <div className="rounded-2xl bg-amber-500/5 border border-amber-500/20 px-6 py-6 space-y-4">
          <div className="flex items-start gap-3">
            <span className="text-amber-400 text-xl flex-shrink-0">⚡</span>
            <div>
              <h2 className="text-sm font-semibold text-white">You have an unfinished test</h2>
              <p className="text-xs text-slate-400 mt-1">
                You were on question {resumeAttempt.current_question_index + 1} of{" "}
                {resumeAttempt.questions?.length ?? 10} for{" "}
                <span className="text-amber-300 font-medium">{resumeAttempt.skill}</span>.
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <button
              id="resume-test-btn"
              onClick={handleResume}
              className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400
                         text-sm font-semibold text-slate-900 transition-all duration-150
                         active:scale-[0.98]"
            >
              Resume Test
            </button>
            <button
              id="discard-test-btn"
              onClick={handleDiscard}
              className="flex-1 py-2.5 rounded-xl bg-white/5 border border-white/10
                         hover:bg-white/10 text-sm font-medium text-slate-400 hover:text-white
                         transition-all duration-150 active:scale-[0.98]"
            >
              Start New
            </button>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════
          STEP: generating
      ════════════════════════════════════════════════════ */}
      {step === "generating" && (
        <div className="rounded-2xl bg-violet-500/5 border border-violet-500/20 px-6 py-4">
          <LoadingSpinner label={`Generating ${numQuestions} ${difficulty} questions for "${capitalizeSkill(skill)}"...`} />
        </div>
      )}

      {/* ════════════════════════════════════════════════════
          STEP: question_flow
      ════════════════════════════════════════════════════ */}
      {step === "question_flow" && currentQ && (
        <div className="space-y-4">
          {/* Progress bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Question {currentIdx + 1} of {questions.length}</span>
              <span>{answeredCount}/{questions.length} answered</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-500 transition-all duration-300"
                style={{ width: `${((currentIdx + 1) / questions.length) * 100}%` }}
              />
            </div>
          </div>

          {/* Question card */}
          <div className="rounded-2xl bg-white/5 border border-white/10 px-6 py-6 space-y-5">
            {/* Question meta + prompt */}
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs text-slate-500 uppercase tracking-wide font-medium">
                  {formatQuestionType(currentQ.type)}
                </span>
                <span className="text-slate-700">·</span>
                <span className="text-xs text-violet-400">{capitalizeSkill(currentQ.skill || skill)}</span>
              </div>
              <p className="text-base font-medium text-white leading-snug">
                {currentQ.prompt}
              </p>
              {currentQ.codeSnippet && <CodeBlock code={currentQ.codeSnippet} />}
            </div>

            {/* MCQ options */}
            {(currentQ.type === "mcq" || currentQ.type === "code_mcq") && currentQ.options && (
              <div className="space-y-2" role="radiogroup" aria-label="Answer options">
                {currentQ.options.map((opt, i) => {
                  const selected = answers[currentQ.id] === String(i);
                  return (
                    <label
                      key={i}
                      className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer
                                 transition-all duration-150
                                 ${selected
                                   ? "bg-violet-500/15 border-violet-500/50"
                                   : "bg-white/3 border-white/8 hover:bg-white/8 hover:border-white/15"
                                 }`}
                    >
                      <input
                        type="radio"
                        name={`q-${currentQ.id}`}
                        value={String(i)}
                        checked={selected}
                        onChange={() => handleAnswerChange(currentQ.id, String(i))}
                        className="mt-0.5 accent-violet-500 flex-shrink-0"
                      />
                      <span className="text-sm text-slate-300 leading-snug">{opt}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {/* Fill-blank / code-fill-blank input */}
            {(currentQ.type === "fill_blank" || currentQ.type === "code_fill_blank") && (
              <input
                id={`answer-${currentQ.id}`}
                type="text"
                value={answers[currentQ.id] ?? ""}
                onChange={(e) => handleAnswerChange(currentQ.id, e.target.value)}
                placeholder="Type your answer…"
                className="w-full bg-slate-900 border border-white/10 rounded-xl px-4 py-3
                           text-sm text-white placeholder:text-slate-600 outline-none
                           focus:border-violet-500/50 focus:ring-2 focus:ring-violet-500/30
                           transition-all duration-150"
              />
            )}
          </div>

          {/* Navigation */}
          <div className="flex gap-3">
            {currentIdx > 0 && (
              <button
                id="prev-question-btn"
                onClick={handleBack}
                className="px-5 py-2.5 rounded-xl bg-white/5 border border-white/10
                           hover:bg-white/10 text-sm font-medium text-slate-400 hover:text-white
                           transition-all duration-150"
              >
                ← Back
              </button>
            )}
            <div className="flex-1" />
            {!isLastQuestion ? (
              <button
                id="next-question-btn"
                onClick={handleNext}
                className="px-6 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500
                           text-sm font-semibold text-white transition-all duration-150
                           active:scale-[0.98]"
              >
                Next →
              </button>
            ) : (
              <button
                id="submit-test-btn"
                onClick={handleSubmit}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600
                           hover:from-violet-500 hover:to-indigo-500
                           text-sm font-semibold text-white transition-all duration-150
                           active:scale-[0.98]"
              >
                Submit Test ✓
              </button>
            )}
          </div>

          {/* Unanswered reminder */}
          {isLastQuestion && answeredCount < questions.length && (
            <p className="text-xs text-amber-400/80 text-center">
              You have {questions.length - answeredCount} unanswered question{questions.length - answeredCount !== 1 ? "s" : ""}. You can still submit — unanswered questions count as wrong.
            </p>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════
          STEP: grading
      ════════════════════════════════════════════════════ */}
      {step === "grading" && (
        <div className="rounded-2xl bg-violet-500/5 border border-violet-500/20 px-6 py-4">
          <LoadingSpinner label="Grading your answers…" />
        </div>
      )}

      {/* ════════════════════════════════════════════════════
          STEP: results
      ════════════════════════════════════════════════════ */}
      {step === "results" && grading && (
        <ResultsScreen
          grading={grading}
          questions={questions}
          skill={skill || attempt?.skill || ""}
          difficulty={difficulty ?? "intermediate"}
          onRestart={handleRestart}
        />
      )}
    </div>
  );
}
