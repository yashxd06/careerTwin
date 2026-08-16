# Project Context: Career Digital Twin (CareerOS)

## Overview
An AI-powered predictive career intelligence platform that creates a dynamic "digital twin" of a student/engineer's professional profile. It evaluates skill gaps against real job descriptions using RAG (Retrieval-Augmented Generation) and provides grounded, transparent learning roadmaps and mock interviews.

## Core Philosophy & Design Rules
1. **Transparent Rubrics Over Black-Box Scores:** Never generate fake precision metrics (e.g., "42% match for Google" or "Salary will increase by ₹2 LPA"). Use inspectable, evidence-based competency rubrics (e.g., "System Design appears in 85% of listings; you have a gap here").
2. **Strict Schema Enforcement:** All LLM outputs MUST be constrained using Pydantic schemas (FastAPI) and structured JSON outputs. Never accept unvalidated raw text responses from the AI for core features.
3. **Honesty & Disclaimers:** Include an AI disclaimer on all generated insights acknowledging that scores are derived from semantic matching, not internal hiring algorithms.

What's actually real and buildable
1.Resume/GitHub/profile parsing into structured JSON — totally doable, boring CRUD + PDF parsing + GitHub API.
2.RAG matching resume against job descriptions — real, well-trodden pattern (embeddings + pgvector/Pinecone). This part of your architecture is legit.
3.Skill gap analysis vs. a JD — doable and useful, this is basically "semantic diff."
4.AI mentor / mock interview chat — very doable, LLMs are good at this, and it's probably your highest-value, lowest-risk feature.
5.LeetCode stats ingestion — heads up, LeetCode has no official public API. People scrape an unofficial GraphQL endpoint that breaks/changes without notice. Build for that fragility or drop it from v1.
6."Autonomous application tracker agents" (Phase 4) — this means browser automation applying to jobs on your behalf. This is a rabbit hole of ToS violations, CAPTCHAs, and brittle automation. Big scope cut candidate.

## Tech Stack
- **Backend:** Python (FastAPI), Pydantic v2
- **Database:** PostgreSQL (Relational data) + `pgvector` (Vector embeddings for JDs & resumes)
- **AI/LLM:** Gemini / Claude via Structured Outputs & RAG pipelines
- **Frontend:** React / Next.js (Dashboard, Skill Radar, Gap Analysis UI)
