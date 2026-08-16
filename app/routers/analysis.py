from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from typing import List
import uuid

from app.modules.schemas import GapAnalysisResponse, CompetencyModel, RoadmapModel
from app.services.llm_service import generate_gap_analysis
from app.services.dataset_service import find_job_by_id, JobNotFoundError

router = APIRouter()

class AnalyzeGapRequest(BaseModel):
    candidate_id: uuid.UUID
    target_job_id: str
    current_skills: List[str]
    academic_background: str

@router.post("/analyze-gap", response_model=GapAnalysisResponse)
async def analyze_gap(request: AnalyzeGapRequest, fast_req: Request):
    try:
        job_data = find_job_by_id(request.target_job_id, fast_req.app.state.dataset)
    except JobNotFoundError:
        raise HTTPException(status_code=404, detail="Job description not found")

    return await generate_gap_analysis(
        job_data=job_data,
        candidate_skills=request.current_skills,
        academic_background=request.academic_background
    )
