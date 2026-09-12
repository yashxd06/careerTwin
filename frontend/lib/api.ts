/**
 * Typed API client for the Career Digital Twin backend.
 *
 * All function signatures for all four backend endpoints are defined here so
 * later phases only need to wire them up — no new API boilerplate required.
 * Types mirror the backend Pydantic schemas exactly (field names unchanged).
 */

const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function apiFetch<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`API ${res.status} on ${path}: ${detail}`);
  }
  return res.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Types — mirrored from backend schemas.py (field names unchanged)
// ---------------------------------------------------------------------------

export interface UserFindOrCreateRequest {
  name: string;
  email: string;
}

/** Stored in localStorage and held in CurrentUserContext. */
export interface UserSession {
  user_id: string;
  profile_id: string;
  email: string;
  name: string | null;
  /** Phase 7 — preset filename (e.g. "pfp2.jpg"). Null = use app default. */
  avatar_id: string | null;
  /** Phase 7 — preset filename (e.g. "blue-gothic.webp"). Null = use app default. */
  banner_id: string | null;
}

export interface ProfileResponse {
  id: string;
  user_id: string;
  current_skills: string[];
  academic_background: string | null;
  created_at: string;
}

export interface GapAnalysisLogResponse {
  id: string;
  profile_id: string;
  target_job_id: string;
  /** Stored JSON of a GapAnalysisResponse — never null after a successful analysis. */
  analysis_result: GapAnalysisResponse | null;
  created_at: string;
}

export interface JobRecommendation {
  id: string;
  title: string;
  department: string | null;
  similarity_score: number;
}

export interface AnalyzeGapRequest {
  candidate_id: string;
  target_job_id: string;
}

export type ReadinessLevel =
  | "Early Stage"
  | "Developing"
  | "Role Ready"
  | "Highly Qualified";

export type ConfidenceLevel = "Low" | "Medium" | "High";
export type CompetencyStatus = "Gap" | "Met" | "Exceeds" | "Partial";
export type PriorityLevel = "Low" | "Medium" | "High" | "Critical";

export interface CompetencyModel {
  competency_name: string;
  required_level: string;
  candidate_level: string;
  status: CompetencyStatus;
  missing_keywords: string[];
}

export interface RoadmapItem {
  priority: PriorityLevel;
  topic: string;
  estimated_weeks: number;
  justification: string;
}

export interface GapAnalysisResponse {
  target_role: string;
  readiness_band: ReadinessLevel;
  analysis_confidence: ConfidenceLevel;
  core_competencies: CompetencyModel[];
  learning_roadmap: RoadmapItem[];
  ai_confidence_disclaimer: string;
  /**
   * Present only on fresh analyzeGap() calls — not in stored history entries.
   * Used to wire "Start Quest" buttons on the roadmap without a separate lookup.
   */
  analysis_log_id?: string;
}

// ---------------------------------------------------------------------------
// API functions
// ---------------------------------------------------------------------------

/**
 * Phase 1 — Find or create a User+Profile by email.
 * This is the only function actually called in Phase 1.
 */
export async function findOrCreateUser(
  payload: UserFindOrCreateRequest
): Promise<UserSession> {
  return apiFetch<UserSession>("/api/v1/users/find-or-create", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface ProfileUpdateRequest {
  current_skills: string[];
  academic_background: string;
}
/**
 * Phase 5 — Fetch a single profile by ID (used on hydration to check skill completion).
 */
export async function getProfile(
  profileId: string
): Promise<ProfileResponse> {
  return apiFetch<ProfileResponse>(`/api/v1/profiles/${profileId}`);
}


export async function updateProfile(
  profileId: string,
  payload: ProfileUpdateRequest
): Promise<ProfileResponse> {
  return apiFetch<ProfileResponse>(`/api/v1/profiles/${profileId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

// Phase 7 — update preset avatar / banner selection
export interface AppearanceUpdateRequest {
  avatar_id?: string | null;
  banner_id?: string | null;
}

export async function updateAppearance(
  userId: string,
  payload: AppearanceUpdateRequest
): Promise<UserSession> {
  return apiFetch<UserSession>(`/api/v1/users/${userId}/appearance`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

/**
 * Phase 2 — Fetch gap analysis history for a profile.
 */
export async function getHistory(
  profileId: string
): Promise<GapAnalysisLogResponse[]> {
  return apiFetch<GapAnalysisLogResponse[]>(
    `/api/v1/profiles/${profileId}/history`
  );
}

/**
 * Phase 3 — Get top 5 semantically matched job recommendations.
 * Note: returns empty list if candidate profile has no skills filled in.
 */
export async function getRecommendations(
  candidateId: string
): Promise<JobRecommendation[]> {
  return apiFetch<JobRecommendation[]>("/api/v1/recommend-roles", {
    method: "POST",
    body: JSON.stringify({ candidate_id: candidateId }),
  });
}

/**
 * Phase 4 — Run the full LLM gap analysis for a specific job.
 */
export async function analyzeGap(
  payload: AnalyzeGapRequest
): Promise<GapAnalysisResponse> {
  return apiFetch<GapAnalysisResponse>("/api/v1/analyze-gap", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// ---------------------------------------------------------------------------
// Quest types — shared contract with AI mentor (field names must not change)
// ---------------------------------------------------------------------------

export interface Quest {
  id: string;
  profile_id: string;
  source_analysis_log_id: string;
  topic: string;
  source_role: string;
  priority: string;
  target_weeks: number;
  justification: string;
  status: "active" | "completed" | "abandoned";
  started_at: string;
  completed_at: string | null;
  progress_notes: Array<{ timestamp: string; note: string }>;
}

export interface RecommendedQuestItem {
  topic: string;
  source_role: string;
  priority: string;
  target_weeks: number;
  justification: string;
  source_analysis_log_id: string;
}

export interface QuestCreateRequest {
  profile_id: string;
  source_analysis_log_id: string;
  topic: string;
  source_role: string;
  priority: string;
  target_weeks: number;
  justification: string;
}

// Phase 6 — Quest API functions

export async function createQuest(payload: QuestCreateRequest): Promise<Quest> {
  return apiFetch<Quest>("/api/v1/quests/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getActiveQuests(profileId: string): Promise<Quest[]> {
  return apiFetch<Quest[]>(`/api/v1/quests/${profileId}/active`);
}

export async function getCompletedQuests(profileId: string): Promise<Quest[]> {
  return apiFetch<Quest[]>(`/api/v1/quests/${profileId}/completed`);
}

export async function getRecommendedQuests(
  profileId: string
): Promise<RecommendedQuestItem[]> {
  return apiFetch<RecommendedQuestItem[]>(
    `/api/v1/quests/${profileId}/recommended`
  );
}

export async function addQuestProgress(
  questId: string,
  note: string
): Promise<Quest> {
  return apiFetch<Quest>(`/api/v1/quests/${questId}/progress`, {
    method: "PATCH",
    body: JSON.stringify({ note }),
  });
}

export async function completeQuest(questId: string): Promise<Quest> {
  return apiFetch<Quest>(`/api/v1/quests/${questId}/complete`, {
    method: "PATCH",
  });
}

export async function abandonQuest(questId: string): Promise<Quest> {
  return apiFetch<Quest>(`/api/v1/quests/${questId}/abandon`, {
    method: "PATCH",
  });
}

// ---------------------------------------------------------------------------
// Mock Interview types
// ---------------------------------------------------------------------------

export type QuestionType = "mcq" | "fill_blank" | "code_mcq" | "code_fill_blank";

export interface InterviewQuestion {
  id: string;
  type: QuestionType;
  skill: string;
  prompt: string;
  codeSnippet: string | null;
  options: string[] | null;
  correctIndex: number | null;
  acceptedAnswers: string[] | null;
  marks: number;
}

export interface MockInterviewAttempt {
  id: string;
  profile_id: string;
  skill: string;
  status: "in_progress" | "completed";
  questions: InterviewQuestion[] | null;
  answers: Record<string, string> | null;
  current_question_index: number;
  score: number | null;
  grading_result: GradingResponse | null;
  created_at: string;
  completed_at: string | null;
}

export interface GradingResultItem {
  id: string;
  userAnswer: string;
  isCorrect: boolean;
  correctAnswer: string;
  explanation: string;
}

export interface GradingResponse {
  totalScore: number;
  results: GradingResultItem[];
}

export interface PastScoreItem {
  skill: string;
  score: number;
  total_questions?: number;
  completed_at: string;
}

// ---------------------------------------------------------------------------
// Mock Interview API functions
// ---------------------------------------------------------------------------

export async function generateInterview(
  profileId: string,
  skill: string,
  difficulty: "beginner" | "intermediate" | "pro",
  numQuestions: number
): Promise<MockInterviewAttempt> {
  return apiFetch<MockInterviewAttempt>("/api/v1/interview/generate", {
    method: "POST",
    body: JSON.stringify({
      profile_id: profileId,
      skill,
      difficulty,
      num_questions: numQuestions,
    }),
  });
}

export async function getInProgressAttempt(
  profileId: string
): Promise<MockInterviewAttempt | null> {
  try {
    return await apiFetch<MockInterviewAttempt>(
      `/api/v1/interview/${profileId}/in-progress`
    );
  } catch {
    // 404 = no in-progress attempt — normalise to null
    return null;
  }
}

export async function updateAttemptState(
  attemptId: string,
  answers: Record<string, string>,
  currentQuestionIndex: number
): Promise<MockInterviewAttempt> {
  return apiFetch<MockInterviewAttempt>(`/api/v1/interview/${attemptId}/state`, {
    method: "PATCH",
    body: JSON.stringify({ answers, current_question_index: currentQuestionIndex }),
  });
}

export async function submitAttempt(attemptId: string): Promise<GradingResponse> {
  return apiFetch<GradingResponse>(`/api/v1/interview/${attemptId}/submit`, {
    method: "POST",
  });
}

export async function discardAttempt(attemptId: string): Promise<void> {
  await apiFetch<void>(`/api/v1/interview/${attemptId}`, {
    method: "DELETE",
  });
}

export async function getPastScores(profileId: string): Promise<PastScoreItem[]> {
  return apiFetch<PastScoreItem[]>(`/api/v1/interview/${profileId}/past-scores`);
}
