# Project Context: Career Digital Twin (CareerOS)

## Overview
An AI-powered predictive career intelligence platform that creates a dynamic "digital twin" of a student/engineer's professional profile. It evaluates skill gaps against real job descriptions using RAG (Retrieval-Augmented Generation), provides grounded, transparent learning roadmaps, and tracks progress through a lightweight quest system. An AI mentor is the next feature in progress.

## Core Philosophy & Design Rules
1. **Transparent Rubrics Over Black-Box Scores:** Never generate fake precision metrics (e.g., "42% match for Google" or "Salary will increase by ₹2 LPA"). Use inspectable, evidence-based competency rubrics (e.g., "System Design appears in 85% of listings; you have a gap here").
2. **Strict Schema Enforcement:** All LLM outputs MUST be constrained using Pydantic schemas (FastAPI) and structured JSON outputs. Never accept unvalidated raw text responses from the AI for core features.
3. **Honesty & Disclaimers:** Include an AI disclaimer on all generated insights acknowledging that scores are derived from semantic matching, not internal hiring algorithms. This disclaimer must be visually prominent in the UI, not buried in fine print.
4. **Explicit Signals Over Inferred Ones:** Where possible, prefer user-confirmed data (e.g., a manually marked "quest completed") over LLM-inferred judgments (e.g., guessing skill level from a bare skill name). The latter is a soft heuristic, not a measurement — treat it accordingly.

## Tech Stack
- **Backend:** Python (FastAPI, async), Pydantic v2
- **Database:** PostgreSQL + `pgvector`, running locally via Docker (`pgvector/pgvector:pg16`). SQLite is fully retired — do not reintroduce `JsonVariant` or SQLite-specific code.
- **AI/LLM:** Google GenAI SDK (`google-genai`) — Gemini models for generation, `gemini-embedding-001` for embeddings.
- **Frontend:** Next.js (App Router, TypeScript, Tailwind), React Context for identity, `recharts` for the skill radar.

---

## Current Architecture & File Roles

**Backend**
- `app/db/session.py` — `AsyncEngine` (asyncpg) + `async_sessionmaker` + `get_db()`. Includes a `connect` event listener registering the `pgvector` codec (`register_vector`) — required for vector serialization to work at all with asyncpg.
- `app/models/database.py` — SQLAlchemy 2.0 ORM: `User`, `CandidateProfile`, `GapAnalysisLog`, `JobRecord` (pgvector-backed, `Vector(768)` embedding column), `Quest`. Uses `Mapped`/`mapped_column`, `JSONB` directly (no more hybrid `JsonVariant`), cascade deletes on relationships.
- `app/modules/schemas.py` — Pydantic v2 contracts: profile schemas, `GapAnalysisResponse` (+ `CompetencyModel`, `RoadmapModel`), `JobDescriptionData` (dataset schema, includes `description_text` computed field), `JobRecommendation`, Quest request/response schemas.
- `app/main.py` — `lifespan` handler: enables the `vector` Postgres extension, runs `create_all`, runs an idempotent `ALTER TABLE users ADD COLUMN IF NOT EXISTS name VARCHAR`. CORS enabled for `localhost:3000`.
- `app/api/v1/profiles.py` — `POST /profiles/`, `GET /profiles/{id}`, `PUT /profiles/{id}`, `GET /profiles/{id}/history`.
- `app/api/v1/users.py` — `POST /users/find-or-create` (email-keyed identity, returns `{user_id, profile_id, email, name}` — NOT the full profile; frontend fetches skills/background separately via `GET /profiles/{id}`).
- `app/api/v1/recommend.py` — `POST /recommend-roles`: embeds candidate text (`task_type="RETRIEVAL_QUERY"`), queries `JobRecord` via `cosine_distance`, over-fetches (top 30) and **dedupes by title** before returning top 5 — see "Hard-Learned Lessons" below for why.
- `app/routers/analysis.py` & `llm_service.py` — Gap analysis. Execution order: profile existence guard (404) → fetch `JobRecord` (404 if missing) → adapt to `JobDescriptionData` via `_job_record_to_schema` → `generate_gap_analysis()` → persist `GapAnalysisLog` → commit. Log is only written after a successful LLM response.
- `app/api/v1/quests.py` — Quest CRUD (see dedicated section below).
- `scripts/` — `ingest_jobs.py` (resumable job embedding ingestion), `verify_persistence.py`, `verify_pgvector_setup.py`, `verify_recommendations.py`, `verify_end_to_end.py`.

**Frontend (`frontend/`)**
- `contexts/CurrentUserContext.tsx` — single source of truth for identity + profile. On hydration (login or page refresh from localStorage): reads session → fetches full profile via `GET /profiles/{id}` → THEN renders the completion gate based on real `current_skills` data, not an assumed state. Exposes `refreshProfile()`.
- `components/IdentityGate.tsx`, `OnboardingForm.tsx`, `ProfileCompletionForm.tsx`, `ProfilePage.tsx` — identity + profile view/edit flow.
- `components/RecommendationsView.tsx` — displays top 5 job matches, `similarity_score` shown as `%` (already server-converted from distance, do not re-invert on frontend).
- `components/GapAnalysisView.tsx` — **takes `{ analysis: GapAnalysisResponse, jobTitle: string }` as props, fully decoupled from where the data came from** (fresh LLM call or a stored history row). Renders the radar chart (categorical levels mapped to 1-4 for the chart axes only; original label strings shown in tooltips, never raw numbers), the priority-sorted roadmap, and the disclaimer.
- `components/HistoryView.tsx` — reads `GapAnalysisLog.analysis_result` directly from `GET /profiles/{id}/history`. **Never calls `analyzeGap()`** — viewing history is a pure read, no new LLM call, no new DB write.
- `components/QuestsView.tsx` — see Quest section below.

---

## Crucial Engineering Constraints ("Do Not Revert" List)

1. **No `extra="forbid"` in Pydantic Models.** The Gemini API rejects the resulting `"additionalProperties": false` directive with a `400 INVALID_ARGUMENT`.
2. **No `Literal` Defaults.** Assigning a default to a `Literal` field crashes the Gemini SDK's schema parser on the `"default"` keyword.
3. **Do NOT Rename `candidate_id`** in `AnalyzeGapRequest` — it's the working lookup key for `CandidateProfile.id`.
4. **Only use `google-genai`**, never the deprecated `google.generativeai`.
5. **Embedding model/config must stay in sync between ingestion and query time.** Always `gemini-embedding-001`, always `output_dimensionality=768`. Ingestion uses `task_type="RETRIEVAL_DOCUMENT"`; query time uses `task_type="RETRIEVAL_QUERY"`. Mismatching these produces vectors in incompatible spaces — results will look structurally valid (no errors) while being semantically meaningless. This has already been carefully verified working; do not change one side without the other.
6. **`create_all` does NOT alter existing tables.** It only creates missing tables. Any new column on an existing model needs an explicit idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` in the lifespan handler (see the `users.name` column as the working example).
create_all must always run BEFORE any manual ALTER TABLE statements in the lifespan handler, not after. This was invisible in local dev because the local DB already had all tables from earlier phases — it only surfaced when running against a genuinely fresh database (first discovered during the Supabase migration). Any new idempotent ALTER TABLE addition must be appended after the create_all call, never before.
7. **`JobRecord.id` = the dataset's `JobID`** (e.g. `"NET-F-001"`), never a freshly generated UUID — this is required for ingestion's resume-on-restart logic to correctly detect already-ingested records.
8. **SQLite in-memory test databases need `StaticPool`.** Without it, each connection gets its own separate empty in-memory DB, causing confusing "table not found" failures in verify scripts.

---

## Architectural Decisions & Hard-Learned Lessons

### Vector Search & Recommendation Diversity
The dataset contains many near-duplicate job records under the same `Title` (e.g. 20 `.NET Developer` variants). Embedding every record individually (rather than merging duplicates) was a deliberate choice — it preserves useful variance for gap analysis (deep-diving one specific job). **But it means naive top-5 nearest-neighbor search returns 5 near-identical variants of one title**, not diverse options. Fix: `/recommend-roles` over-fetches (top 30 by cosine distance) then dedupes by `title` in Python before truncating to 5. Do not "fix" this by deduplicating the dataset itself — that would remove real signal used elsewhere.

### Schema Adapters & Tech Debt
- **`_job_record_to_schema` adapter** (`app/routers/analysis.py`): bridges the narrower `JobRecord` ORM model to the richer `JobDescriptionData` schema the LLM service expects.
- **The `Responsibilities` smuggling trick:** inside that adapter, `Responsibilities = [job.description_text]` — deliberately repurposes that field to carry the full job description text through the schema's `@computed_field` pathway. It does not contain actual bulleted responsibilities. (Commented in code; noting here too since it's non-obvious.)

### LLM-Inferred Skill Levels Are Soft Judgments, Not Measurements
`core_competencies[].candidate_level` in `GapAnalysisResponse` is the LLM's inference from the candidate's free-text skills/background — not a real measurement. It leans heavily on explicit phrases in the user's own text (e.g. "no formal cloud training" → Docker/AWS graded low) and treats skills absent from the candidate's list as weak by default. This is honest, explainable inference, not fake precision — but it's still a guess. A future improvement (not yet built): let users self-rate listed skills at profile-completion time and feed that explicit rating into the analysis prompt, rather than relying entirely on LLM inference from a bare skill list.

---

## Quest System (Contract for AI Mentor Work — Read This Before Building)

The quest system is complete and verified. It exists specifically to give the upcoming AI mentor **structured, queryable state** to reason over, instead of needing to parse unstructured chat history to "remember" what a user is working on.

**Model — `Quest`** (`app/models/database.py`):
```
id, profile_id (FK, indexed)
source_analysis_log_id (FK -> GapAnalysisLog — which analysis this came from)
topic (str)
source_role (str — job title this was recommended for)
priority (str: Critical / High / Medium / Low)
target_weeks (int)
justification (str — inherited from the roadmap item's "why this matters")
status (str: active | completed | abandoned)
started_at (DateTime), completed_at (DateTime, nullable)
progress_notes (JSONB — list of {timestamp, note}, user's own free-text check-ins)
```

**Key behavioral facts:**
- Quests are only created when a user explicitly clicks "Start Quest" on a roadmap item (in `GapAnalysisView`, works for both fresh and historical analyses).
- **"Recommended" quests are NOT stored rows.** `GET /quests/{profile_id}/recommended` computes them live each call: pulls `learning_roadmap` items from the profile's last 3 `GapAnalysisLog` entries, dedupes by topic, excludes anything matching an existing active/completed quest's topic. Don't expect a `status="recommended"` value anywhere — it doesn't exist.
- `abandoned` quests are soft-hidden — excluded from active/completed/recommended lists, not deleted.
- Progress is user-logged only (`PATCH /quests/{id}/progress`, appends a note). The system never auto-infers "you've probably learned this" — completion is always a manual user action (`PATCH /quests/{id}/complete`). Keep this pattern in the mentor too: even if the mentor discusses a quest, don't have it silently mark things complete on its own inference.

**How the mentor should use this data:** query `GET /quests/{profile_id}/active` and reason over `started_at` vs. `target_weeks` (e.g. "started 13 days ago, 2-week target → 3 days overdue") as plain structured data — this is a calculation, not something the mentor needs to infer from conversation memory. This is what makes "how's Docker going?" possible without the mentor needing real long-term chat memory.

**Rewards/gamification (XP, streaks, badges) are explicitly deferred** — not built, not planned yet. Don't design the mentor around gamification hooks that don't exist.

---

## Project Status
- **Phase 4 (End-to-end pipeline: profile → recommend → analyze → persist):** COMPLETE, HTTP-verified.
- **Phase 5 (Frontend dashboard — identity, profile, recommendations, gap analysis, history):** COMPLETE.
- **Phase 6 (Quest system):** COMPLETE.
- **Next Milestone:** AI Mentor — two scoped modes planned (not a general open-ended chatbot):
  1. **"Explain my gap analysis"** — Q&A grounded in the currently-viewed `GapAnalysisResponse`.
  2. **"Mock interview on my weak areas"** — structured questions generated from `missing_keywords` / low `candidate_level` competencies, with feedback per answer.
  Quest-awareness (reading active quest state into the mentor's context) is a planned extension of mode 1, not a separate mode.
- **Not yet built / explicitly deferred:** real authentication (currently email-only, no password/OAuth — planned as a dedicated phase before any public deployment), quest rewards/gamification, LeetCode/GitHub ingestion, resume PDF parsing, cohort benchmarking.