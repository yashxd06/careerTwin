import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models.database import User, CandidateProfile
from app.modules.schemas import (
    UserFindOrCreateRequest,
    UserSessionSchema,
    UserAppearanceRequest,
)

router = APIRouter(tags=["users"])


@router.post("/users/find-or-create", response_model=UserSessionSchema)
async def find_or_create_user(
    payload: UserFindOrCreateRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Idempotent onboarding endpoint.

    Given a name + email:
    1. Finds or creates a User row by email (email is the stable identity key).
    2. Finds or creates a default CandidateProfile for that user.
    3. Returns { user_id, profile_id, email, name, avatar_id, banner_id } —
       everything the frontend CurrentUserProvider needs to persist in localStorage.

    Skills and academic_background are left empty here; the Phase 2 recommendations
    UI must gate on current_skills being non-empty before showing results.
    """
    # 1. Find or create User by email
    user_result = await db.execute(select(User).where(User.email == payload.email))
    user = user_result.scalar_one_or_none()

    if user is None:
        user = User(
            id=str(uuid.uuid4()),
            email=payload.email,
            name=payload.name,
        )
        db.add(user)
        await db.flush()  # write user so FK constraint is satisfied below
    else:
        # Update name if the user already exists and name changed
        if user.name != payload.name:
            user.name = payload.name

    # 2. Find or create the first CandidateProfile for this user
    profile_result = await db.execute(
        select(CandidateProfile)
        .where(CandidateProfile.user_id == user.id)
        .limit(1)
    )
    profile = profile_result.scalar_one_or_none()

    if profile is None:
        profile = CandidateProfile(
            id=str(uuid.uuid4()),
            user_id=user.id,
            current_skills=[],      # Empty — Phase 2 will gate on this
            academic_background="",
        )
        db.add(profile)

    await db.commit()
    await db.refresh(user)
    await db.refresh(profile)

    return UserSessionSchema(
        user_id=user.id,
        profile_id=profile.id,
        email=user.email,
        name=user.name,
        avatar_id=user.avatar_id,
        banner_id=user.banner_id,
    )


@router.patch("/users/{user_id}/appearance", response_model=UserSessionSchema)
async def update_user_appearance(
    user_id: str,
    payload: UserAppearanceRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Phase 7 — Update a user's preset avatar and/or banner selection.

    Accepts { avatar_id, banner_id } (both optional/nullable).
    Stores only the filename; path resolution happens on the frontend.
    Returns the updated UserSessionSchema so the frontend can sync its session.
    """
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found.")

    # Only update fields that were explicitly provided (not None means "clear it",
    # so we patch unconditionally for both — both fields are nullable by design).
    if payload.avatar_id is not None:
        user.avatar_id = payload.avatar_id
    if payload.banner_id is not None:
        user.banner_id = payload.banner_id

    await db.commit()
    await db.refresh(user)

    # Fetch the associated profile to build the full session response
    profile_result = await db.execute(
        select(CandidateProfile)
        .where(CandidateProfile.user_id == user.id)
        .limit(1)
    )
    profile = profile_result.scalar_one_or_none()
    if profile is None:
        raise HTTPException(status_code=404, detail="No profile found for this user.")

    return UserSessionSchema(
        user_id=user.id,
        profile_id=profile.id,
        email=user.email,
        name=user.name,
        avatar_id=user.avatar_id,
        banner_id=user.banner_id,
    )
