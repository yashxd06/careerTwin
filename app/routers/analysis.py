import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from typing import List
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models.database import CandidateProfile, GapAnalysisLog
from app.modules.schemas import GapAnalysisResponse
from app.services.llm_service import generate_gap_analysis
from app.services.dataset_service import find_job_by_id, JobNotFoundError

router = APIRouter()


class AnalyzeGapRequest(BaseModel):
    candidate_id: uuid.UUID
    target_job_id: str
    current_skills: List[str]
    academic_background: str


@router.post("/analyze-gap", response_model=GapAnalysisResponse)
async def analyze_gap(
    request: AnalyzeGapRequest,
    fast_req: Request,
    db: AsyncSession = Depends(get_db),
):
    # 1. Verify CandidateProfile exists
    result = await db.execute(
        select(CandidateProfile).where(CandidateProfile.id == str(request.candidate_id))
    )
    profile = result.scalar_one_or_none()
    if profile is None:
        raise HTTPException(
            status_code=404,
            detail="Candidate profile not found. Please create a profile via /api/v1/profiles/ first.",
        )

    # 2. Resolve job from in-memory dataset
    try:
        job_data = find_job_by_id(request.target_job_id, fast_req.app.state.dataset)
    except JobNotFoundError:
        raise HTTPException(status_code=404, detail="Job description not found")

    # 3. Call LLM — exceptions bubble up; no DB write on failure
    response = await generate_gap_analysis(
        job_data=job_data,
        candidate_skills=request.current_skills,
        academic_background=request.academic_background,
    )

    # 4. Persist GapAnalysisLog only after a successful LLM response
    analysis_data = response.model_dump(mode="json")
    log = GapAnalysisLog(
        id=str(uuid.uuid4()),
        profile_id=str(request.candidate_id),
        target_job_id=request.target_job_id,
        analysis_result=analysis_data,
    )
    db.add(log)
    await db.commit()

    return response
