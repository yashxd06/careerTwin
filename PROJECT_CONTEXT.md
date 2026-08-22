# Project Context: Career Digital Twin (CareerOS)[cite: 1]

## Overview[cite: 1]
An AI-powered predictive career intelligence platform that creates a dynamic "digital twin" of a student/engineer's professional profile.[cite: 1] It evaluates skill gaps against real job descriptions using RAG (Retrieval-Augmented Generation) and provides grounded, transparent learning roadmaps and mock interviews.[cite: 1]

## Core Philosophy & Design Rules[cite: 1]
1. **Transparent Rubrics Over Black-Box Scores:** Never generate fake precision metrics (e.g., "42% match for Google" or "Salary will increase by ₹2 LPA").[cite: 1] Use inspectable, evidence-based competency rubrics (e.g., "System Design appears in 85% of listings; you have a gap here").[cite: 1]
2. **Strict Schema Enforcement:** All LLM outputs MUST be constrained using Pydantic schemas (FastAPI) and structured JSON outputs.[cite: 1] Never accept unvalidated raw text responses from the AI for core features.[cite: 1]
3. **Honesty & Disclaimers:** Include an AI disclaimer on all generated insights acknowledging that scores are derived from semantic matching, not internal hiring algorithms.[cite: 1]

## Feasibility & Scope Notes
*   **Resume/GitHub/profile parsing into structured JSON** — totally doable, boring CRUD + PDF parsing + GitHub API.[cite: 1]
*   **RAG matching resume against job descriptions** — real, well-trodden pattern (embeddings + pgvector/Pinecone).[cite: 1] This part of your architecture is legit.[cite: 1]
*   **Skill gap analysis vs. a JD** — doable and useful, this is basically "semantic diff."[cite: 1]
*   **AI mentor / mock interview chat** — very doable, LLMs are good at this, and it's probably your highest-value, lowest-risk feature.[cite: 1]
*   **LeetCode stats ingestion** — heads up, LeetCode has no official public API.[cite: 1] People scrape an unofficial GraphQL endpoint that breaks/changes without notice.[cite: 1] Build for that fragility or drop it from v1.[cite: 1]
*   **"Autonomous application tracker agents" (Phase 4)** — this means browser automation applying to jobs on your behalf.[cite: 1] This is a rabbit hole of ToS violations, CAPTCHAs, and brittle automation.[cite: 1] Big scope cut candidate.[cite: 1]

## Tech Stack[cite: 1]
- **Backend:** Python (FastAPI), Pydantic v2[cite: 1]
- **Database:** PostgreSQL (Relational data) + `pgvector` (Vector embeddings for JDs & resumes)[cite: 1] *(Note: Currently using SQLite locally with `JsonVariant` for seamless Postgres migration).*
- **AI/LLM:** Google GenAI SDK (`google-genai`) targeting Gemini models via Structured Outputs.
- **Frontend:** React / Next.js (Dashboard, Skill Radar, Gap Analysis UI)[cite: 1]

---

## Current Architecture & File Roles
*   `app/db/session.py`: AsyncEngine + `async_sessionmaker` + `get_db()` dependency manager.
*   `app/models/database.py`: SQLAlchemy 2.0 ORM (`User`, `CandidateProfile`, `GapAnalysisLog`). Uses `Mapped/mapped_column`, `JsonVariant` for SQLite/Postgres hybrid JSON support, and cascade deletes.
*   `app/modules/schemas.py`: Pydantic v2 data contracts (`ProfileCreateSchema`, `ProfileResponseSchema`, `GapAnalysisLogResponseSchema`).
*   `app/main.py`: `lifespan` context creates database tables on startup and caches in-memory synthetic job datasets.
*   `app/api/v1/profiles.py`: Handles `POST /profiles/` (auto-creates User if missing) and `GET /profiles/{id}/history` (returns 404 if profile is absent).
*   `app/routers/analysis.py` & `llm_service.py`: Gap analysis endpoints. Enforces strict execution order: profile existence guard (404) → Gemini LLM call → dump JSON → persist `GapAnalysisLog` → commit DB.
*   `scripts/verify_persistence.py`: Verification suite utilizing a `StaticPool` in-memory SQLite database to prevent connection pooling errors and state pollution.

---

## Crucial Engineering Constraints ("Do Not Revert" List)
Future agents MUST adhere to these backend constraints:
1. **No `extra="forbid"` in Pydantic Models:** Do not use this config in LLM response schemas. The Gemini API backend rejects the resulting `"additionalProperties": false` directive with a `400 INVALID_ARGUMENT` error.
2. **No `Literal` Defaults:** Do not assign defaults to Pydantic `Literal` fields (e.g., `ai_disclaimer: Literal["..."] = "..."`). The Gemini SDK internal schema parser crashes on the `"default"` keyword.
3. **Do NOT Rename `candidate_id`:** In `AnalyzeGapRequest`, `candidate_id` is tied to our working API contract. Treat it exclusively as the lookup key referencing `CandidateProfile.id`.
4. **SDK Dependency:** Only use the modern `google-genai` package. The older `google.generativeai` package is deprecated and its JSON schema parser is broken.

---

## Current System State
*   **Job Matching Status:** The gap analysis currently relies on a **hardcoded ID-lookup** (`target_job_id`). Semantic vector search is NOT yet implemented.
*   **Next Milestone:** Generate text embeddings for the JDs/Profiles and implement a RAG pipeline using `pgvector` to dynamically match candidates against the top 5 job descriptions.

## Architectural Decisions & Hard-Learned Lessons

### 1. Embeddings & Vector Search
*   **Model:** We strictly use `gemini-embedding-001`. Do not use deprecated models like `text-embedding-004`.
*   **Dimensionality Lock:** The Postgres database explicitly uses `Vector(768)`. Every call to the embedding API MUST include `types.EmbedContentConfig(output_dimensionality=768)` to prevent database insertion crashes.
*   **Task Type Split:** To optimize semantic search, we use task-specific encoding. Ingestion scripts must use `task_type="RETRIEVAL_DOCUMENT"`, while search endpoints (`/recommend-roles`) must use `task_type="RETRIEVAL_QUERY"`.
*   **The Golden Sync Rule:** Ingestion and query embedding configurations must remain perfectly synchronized. A mismatch in dimensions or model will completely break the vector search math.

### 2. Database Conventions
*   **Idempotency & Primary Keys:** The `JobRecord.id` column is strictly mapped to the dataset's `JobID` (e.g., "NET-F-001"), NOT a random UUID. This guarantees our ingestion scripts can safely resume after failures without creating duplicate records.