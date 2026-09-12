"""
Interview router — 6 endpoints for the self-contained mock interview flow.

POST   /interview/generate                 — validate skill + generate questions, create attempt
GET    /interview/{profile_id}/in-progress — fetch the single in-progress attempt (404 if none)
PATCH  /interview/{attempt_id}/state       — update answers + current question index
POST   /interview/{attempt_id}/submit      — grade + complete the attempt
DELETE /interview/{attempt_id}             — discard in-progress attempt (restart flow)
GET    /interview/{profile_id}/past-scores — most recent completed attempt per skill
"""
import uuid
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models.database import MockInterviewAttempt
from app.modules.interview_schemas import (
    GradingResponse,
    InterviewGenerateRequest,
    InterviewStateUpdate,
    MockInterviewAttemptSchema,
    PastScoreItem,
)
from app.services.interview_service import generate_interview_questions, grade_interview

router = APIRouter(tags=["interview"])


# ---------------------------------------------------------------------------
# POST /interview/generate
# ---------------------------------------------------------------------------

@router.post("/interview/generate", response_model=MockInterviewAttemptSchema, status_code=201)
async def generate_interview(
    payload: InterviewGenerateRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    1. Call LLM to validate the skill and generate 10 questions.
    2. If the skill is invalid, return 422 with the LLM's invalidReason.
    3. If valid, create (or replace logic is handled client-side with DELETE first)
       a new in-progress MockInterviewAttempt and persist the questions.
    """
    llm_result = await generate_interview_questions(payload.skill, payload.difficulty, payload.num_questions)

    if not llm_result.isValidSkill:
        raise HTTPException(
            status_code=422,
            detail=llm_result.invalidReason or f"'{payload.skill}' doesn't look like a valid skill — try something like 'Python' or 'System Design'.",
        )

    attempt = MockInterviewAttempt(
        id=str(uuid.uuid4()),
        profile_id=payload.profile_id,
        skill=payload.skill,
        status="in_progress",
        questions=[q.model_dump() for q in llm_result.questions],
        answers={},
        current_question_index=0,
    )
    db.add(attempt)
    await db.commit()
    await db.refresh(attempt)
    return attempt


# ---------------------------------------------------------------------------
# GET /interview/{profile_id}/in-progress
# ---------------------------------------------------------------------------

@router.get("/interview/{profile_id}/in-progress", response_model=MockInterviewAttemptSchema)
async def get_in_progress_attempt(
    profile_id: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Returns the single in-progress attempt for this profile, or 404 if none exists.
    """
    result = await db.execute(
        select(MockInterviewAttempt)
        .where(
            MockInterviewAttempt.profile_id == profile_id,
            MockInterviewAttempt.status == "in_progress",
        )
        .order_by(desc(MockInterviewAttempt.created_at))
        .limit(1)
    )
    attempt = result.scalar_one_or_none()
    if attempt is None:
        raise HTTPException(status_code=404, detail="No in-progress attempt found.")
    return attempt


# ---------------------------------------------------------------------------
# PATCH /interview/{attempt_id}/state
# ---------------------------------------------------------------------------

@router.patch("/interview/{attempt_id}/state", response_model=MockInterviewAttemptSchema)
async def update_attempt_state(
    attempt_id: str,
    payload: InterviewStateUpdate,
    db: AsyncSession = Depends(get_db),
):
    """
    Persist partial state (answers + current question index) as the user navigates.
    Only updates in-progress attempts.
    """
    result = await db.execute(
        select(MockInterviewAttempt).where(MockInterviewAttempt.id == attempt_id)
    )
    attempt = result.scalar_one_or_none()
    if attempt is None:
        raise HTTPException(status_code=404, detail="Attempt not found.")
    if attempt.status != "in_progress":
        raise HTTPException(status_code=409, detail="Attempt is not in-progress.")

    # JSONB mutation: reassign for SQLAlchemy change detection
    attempt.answers = dict(payload.answers)
    attempt.current_question_index = payload.current_question_index
    await db.commit()
    await db.refresh(attempt)
    return attempt


# ---------------------------------------------------------------------------
# POST /interview/{attempt_id}/submit
# ---------------------------------------------------------------------------

@router.post("/interview/{attempt_id}/submit", response_model=GradingResponse)
async def submit_attempt(
    attempt_id: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Grade the attempt and mark it completed.
    MCQ + exact fill-blank graded locally; fuzzy fill-blank batched to LLM.
    """
    result = await db.execute(
        select(MockInterviewAttempt).where(MockInterviewAttempt.id == attempt_id)
    )
    attempt = result.scalar_one_or_none()
    if attempt is None:
        raise HTTPException(status_code=404, detail="Attempt not found.")
    if attempt.status != "in_progress":
        raise HTTPException(status_code=409, detail="Attempt is already completed.")

    grading = await grade_interview(
        questions=attempt.questions or [],
        answers=attempt.answers or {},
    )

    attempt.status = "completed"
    attempt.score = grading.totalScore
    attempt.grading_result = grading.model_dump()
    attempt.completed_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(attempt)
    return grading


# ---------------------------------------------------------------------------
# DELETE /interview/{attempt_id}
# ---------------------------------------------------------------------------

@router.delete("/interview/{attempt_id}", status_code=204)
async def discard_attempt(
    attempt_id: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Hard-delete an in-progress attempt. Used when the user chooses 'Start New' 
    over 'Resume' to guarantee only one in-progress attempt exists per profile.
    """
    result = await db.execute(
        select(MockInterviewAttempt).where(MockInterviewAttempt.id == attempt_id)
    )
    attempt = result.scalar_one_or_none()
    if attempt is None:
        raise HTTPException(status_code=404, detail="Attempt not found.")
    if attempt.status != "in_progress":
        raise HTTPException(status_code=409, detail="Can only discard in-progress attempts.")

    await db.delete(attempt)
    await db.commit()


# ---------------------------------------------------------------------------
# GET /interview/{profile_id}/past-scores
# ---------------------------------------------------------------------------

@router.get("/interview/{profile_id}/past-scores", response_model=List[PastScoreItem])
async def get_past_scores(
    profile_id: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Returns the most recent completed attempt per skill for this profile.
    Ordered by completed_at desc. Used to populate the Past Scores section.
    """
    result = await db.execute(
        select(MockInterviewAttempt)
        .where(
            MockInterviewAttempt.profile_id == profile_id,
            MockInterviewAttempt.status == "completed",
            MockInterviewAttempt.score.isnot(None),
        )
        .order_by(desc(MockInterviewAttempt.completed_at))
    )
    all_completed = list(result.scalars().all())

    # Most-recent per skill (dict preserves insertion order → already desc by date)
    seen: dict[str, MockInterviewAttempt] = {}
    for attempt in all_completed:
        key = attempt.skill.lower().strip()
        if key not in seen:
            seen[key] = attempt

    return [
        PastScoreItem(
            skill=a.skill,
            score=a.score,
            total_questions=len(a.questions) if a.questions else 10,
            completed_at=a.completed_at,
        )
        for a in seen.values()
    ]
