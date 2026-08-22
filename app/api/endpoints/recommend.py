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

    # 5. Vector search: order by cosine distance ASC, take top 5
    distance_col = JobRecord.embedding.cosine_distance(candidate_vector).label("distance")
    stmt = (
        select(JobRecord, distance_col)
        .order_by(distance_col.asc())
        .limit(5)
    )
    rows = await db.execute(stmt)
    results = rows.all()

    # 6. Build response — similarity = 1 - cosine_distance
    recommendations = [
        JobRecommendation(
            id=job.id,
            title=job.title,
            department=job.department,
            similarity_score=round(1.0 - float(distance), 4),
        )
        for job, distance in results
    ]
    return recommendations
