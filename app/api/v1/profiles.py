import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models.database import User, CandidateProfile, GapAnalysisLog
from app.modules.schemas import (
    ProfileCreateSchema,
    ProfileUpdateSchema,
    ProfileResponseSchema,
    GapAnalysisLogResponseSchema,
)

router = APIRouter(tags=["profiles"])


@router.post("/profiles/", response_model=ProfileResponseSchema, status_code=201)
async def create_profile(
    payload: ProfileCreateSchema,
    db: AsyncSession = Depends(get_db),
):
    """
    Create a CandidateProfile.
    If the supplied user_id does not exist in the User table, a User row is
    auto-created with a placeholder email before the profile is inserted.
    """
    # 1. Ensure the User exists — create one if not
    result = await db.execute(select(User).where(User.id == payload.user_id))
    user = result.scalar_one_or_none()

    if user is None:
        user = User(
            id=payload.user_id,
            email=f"{payload.user_id}@local.test",
        )
        db.add(user)
        await db.flush()  # write user so FK constraint is satisfied

    # 2. Create the profile
    profile = CandidateProfile(
        id=str(uuid.uuid4()),
        user_id=payload.user_id,
        current_skills=payload.current_skills,
        academic_background=payload.academic_background,
    )
    db.add(profile)
    await db.commit()
    await db.refresh(profile)

    return profile


@router.put("/profiles/{profile_id}", response_model=ProfileResponseSchema)
async def update_profile(
    profile_id: str,
    payload: ProfileUpdateSchema,
    db: AsyncSession = Depends(get_db),
):
    """
    Update current_skills and academic_background on an existing CandidateProfile.
    Returns the updated profile. 404 if profile does not exist.
    """
    result = await db.execute(
        select(CandidateProfile).where(CandidateProfile.id == profile_id)
    )
    profile = result.scalar_one_or_none()
    if profile is None:
        raise HTTPException(status_code=404, detail="Candidate profile not found.")

    profile.current_skills = payload.current_skills
    profile.academic_background = payload.academic_background
    await db.commit()
    await db.refresh(profile)
    return profile


@router.get("/profiles/{profile_id}", response_model=ProfileResponseSchema)
async def get_profile(
    profile_id: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Return a single CandidateProfile by ID.
    Used by the frontend on session hydration to check whether skills are
    already populated (fixing the re-onboarding bug on refresh).
    Returns 404 if the profile does not exist.
    """
    result = await db.execute(
        select(CandidateProfile).where(CandidateProfile.id == profile_id)
    )
    profile = result.scalar_one_or_none()
    if profile is None:
        raise HTTPException(status_code=404, detail="Candidate profile not found.")
    return profile


@router.get(
    "/profiles/{profile_id}/history",
    response_model=List[GapAnalysisLogResponseSchema],
)
async def get_profile_history(
    profile_id: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Return all GapAnalysisLog entries for a profile, sorted by created_at desc.
    Returns 404 if the profile does not exist.
    """
    # Verify profile exists
    result = await db.execute(
        select(CandidateProfile).where(CandidateProfile.id == profile_id)
    )
    profile = result.scalar_one_or_none()
    if profile is None:
        raise HTTPException(status_code=404, detail="Candidate profile not found.")

    # Fetch logs
    logs_result = await db.execute(
        select(GapAnalysisLog)
        .where(GapAnalysisLog.profile_id == profile_id)
        .order_by(desc(GapAnalysisLog.created_at))
    )
    logs = logs_result.scalars().all()
    return logs
