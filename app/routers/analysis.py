import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models.database import CandidateProfile, GapAnalysisLog, JobRecord
from app.modules.schemas import GapAnalysisResponse, JobDescriptionData
from app.services.llm_service import generate_gap_analysis

router = APIRouter()


class AnalyzeGapRequest(BaseModel):
    candidate_id: str
    target_job_id: str


class AnalyzeGapResponse(GapAnalysisResponse):
    """Extends GapAnalysisResponse with the persisted log id so the frontend
    can wire 'Start Quest' buttons without a separate history lookup."""
    analysis_log_id: str


def _job_record_to_schema(job: JobRecord) -> JobDescriptionData:
    """Adapt a JobRecord DB row into the JobDescriptionData shape that
    generate_gap_analysis() expects, without touching the LLM service signature.

    JobDescriptionData.description_text is a @computed_field that joins Skills and
    Responsibilities.  We carry the full stored description through Responsibilities
    so the LLM prompt receives the rich JD text rather than 'not specified'.
    """
    return JobDescriptionData.model_validate(
        {
            "JobID": job.id,
            "Title": job.title,
            "ExperienceLevel": job.department or "Not specified",
            "YearsOfExperience": "Not specified",
            "Skills": [],
            # NOTE: Responsibilities is repurposed here to carry JobRecord.description_text
            # through the existing @computed_field pathway — not actual responsibility bullets.
            # JobDescriptionData.description_text joins Skills + Responsibilities; by putting
            # the full stored JD text here, the LLM prompt receives complete job context
            # without needing to change the generate_gap_analysis() signature.
            "Responsibilities": [job.description_text],
            "Keywords": [],
        }
    )


@router.post("/analyze-gap", response_model=AnalyzeGapResponse)
async def analyze_gap(
    request: AnalyzeGapRequest,
    db: AsyncSession = Depends(get_db),
):
    # 1. Fetch CandidateProfile — 404 if missing
    profile_result = await db.execute(
        select(CandidateProfile).where(CandidateProfile.id == request.candidate_id)
    )
    profile = profile_result.scalar_one_or_none()
    if profile is None:
        raise HTTPException(
            status_code=404,
            detail="Candidate profile not found. Please create a profile via /api/v1/profiles/ first.",
        )

    # 2. Fetch JobRecord from the database — 404 if missing
    job_result = await db.execute(
        select(JobRecord).where(JobRecord.id == request.target_job_id)
    )
    job_record = job_result.scalar_one_or_none()
    if job_record is None:
        raise HTTPException(status_code=404, detail=f"Job '{request.target_job_id}' not found in the database.")

    # 3. Pull candidate skills/background from the persisted profile
    raw_skills = profile.current_skills or []
    if isinstance(raw_skills, list):
        candidate_skills = [str(s) for s in raw_skills]
    elif isinstance(raw_skills, dict):
        candidate_skills = [str(v) for v in raw_skills.values()]
    else:
        candidate_skills = [str(raw_skills)]

    academic_background = profile.academic_background or ""

    # 4. Adapt DB row → JobDescriptionData so we don't break the LLM service signature
    job_data = _job_record_to_schema(job_record)

    # 5. Call LLM — exceptions bubble up as HTTP 500; no DB write on failure
    response = await generate_gap_analysis(
        job_data=job_data,
        candidate_skills=candidate_skills,
        academic_background=academic_background,
    )

    # 6. Persist GapAnalysisLog only after a successful LLM response
    log = GapAnalysisLog(
        id=str(uuid.uuid4()),
        profile_id=request.candidate_id,
        target_job_id=request.target_job_id,
        analysis_result=response.model_dump(mode="json"),
    )
    db.add(log)
    await db.commit()

    return AnalyzeGapResponse(**response.model_dump(), analysis_log_id=log.id)
