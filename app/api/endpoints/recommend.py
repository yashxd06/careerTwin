import asyncio
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from google import genai
from google.genai import types

from app.db.session import get_db
from app.models.database import CandidateProfile, JobRecord

router = APIRouter(tags=["recommendations"])


# ---------------------------------------------------------------------------
# Response Schema
# ---------------------------------------------------------------------------

class JobRecommendation(BaseModel):
    id: str
    title: str
    department: str | None
    similarity_score: float


# ---------------------------------------------------------------------------
# Request Schema
# ---------------------------------------------------------------------------

class RecommendRequest(BaseModel):
    candidate_id: str


# ---------------------------------------------------------------------------
# Helper: embed a text string using Gemini
# ---------------------------------------------------------------------------

async def _embed_text(text: str) -> list[float]:
    client = genai.Client()
    response = await client.aio.models.embed_content(
        model="gemini-embedding-001",
        contents=text,
        config=types.EmbedContentConfig(
            output_dimensionality=768,
            task_type="RETRIEVAL_QUERY",
        ),
    )
    return response.embeddings[0].values


# ---------------------------------------------------------------------------
# Endpoint
# ---------------------------------------------------------------------------

@router.post("/recommend-roles", response_model=List[JobRecommendation])
async def recommend_roles(
    payload: RecommendRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Given a candidate_id, embed their profile text and return the top 5
    semantically closest job roles using pgvector cosine distance.

    Fetches a wider candidate pool (top 30 by distance) then deduplicates
    in Python by (title, department), keeping the single best-ranked variant
    of each unique role. This ensures the returned 5 are genuinely diverse
    rather than 5 near-identical variants of the same title.
    """
    # 1. Fetch the candidate profile — 404 if missing
    result = await db.execute(
        select(CandidateProfile).where(CandidateProfile.id == payload.candidate_id)
    )
    profile = result.scalar_one_or_none()
    if profile is None:
        raise HTTPException(status_code=404, detail="Candidate profile not found.")

    # 2. Synthesize embedding text from profile fields
    skills = profile.current_skills  # stored as JSONB list or dict
    if isinstance(skills, list):
        skills_str = ", ".join(str(s) for s in skills)
    elif isinstance(skills, dict):
        skills_str = ", ".join(str(v) for v in skills.values())
    else:
        skills_str = str(skills) if skills else ""

    background = profile.academic_background or ""
    profile_text = f"Skills: {skills_str}. Background: {background}"

    # 3. Generate embedding for the candidate profile
    candidate_vector = await _embed_text(profile_text)

    # 4. Check if job_records table has any rows; return empty list if not
    count_result = await db.execute(select(func.count()).select_from(JobRecord))
    job_count = count_result.scalar()
    if job_count == 0:
        return []

    # 5. Vector search: fetch top 30 to allow Python-level title deduplication
    distance_col = JobRecord.embedding.cosine_distance(candidate_vector).label("distance")
    stmt = (
        select(JobRecord, distance_col)
        .order_by(distance_col.asc())
        .limit(30)
    )
    rows = await db.execute(stmt)
    results = rows.all()

    # 6. Deduplicate by (title, department) — first occurrence wins (lowest distance)
    #    Walk in similarity order; skip any title+dept combo already seen.
    #    Department differentiates meaningfully (e.g. "Engineer" in two departments
    #    are genuinely different roles), so we key on both.
    seen: set[tuple[str, str | None]] = set()
    recommendations: list[JobRecommendation] = []
    for job, distance in results:
        key = (job.title.lower().strip(), job.department)
        if key in seen:
            continue
        seen.add(key)
        recommendations.append(
            JobRecommendation(
                id=job.id,
                title=job.title,
                department=job.department,
                similarity_score=round(1.0 - float(distance), 4),
            )
        )
        if len(recommendations) == 5:
            break

    return recommendations
