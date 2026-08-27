import uuid
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models.database import Quest, GapAnalysisLog
from app.modules.schemas import (
    QuestCreateRequest,
    QuestProgressRequest,
    QuestSchema,
    RecommendedQuestItem,
)

router = APIRouter(tags=["quests"])

PRIORITY_ORDER = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}


# ---------------------------------------------------------------------------
# POST /quests/ — create a new active quest from a roadmap item
# ---------------------------------------------------------------------------

@router.post("/quests/", response_model=QuestSchema, status_code=201)
async def create_quest(
    payload: QuestCreateRequest,
    db: AsyncSession = Depends(get_db),
):
    quest = Quest(
        id=str(uuid.uuid4()),
        profile_id=payload.profile_id,
        source_analysis_log_id=payload.source_analysis_log_id,
        topic=payload.topic,
        source_role=payload.source_role,
        priority=payload.priority,
        target_weeks=payload.target_weeks,
        justification=payload.justification,
        status="active",
        started_at=datetime.now(timezone.utc),
        progress_notes=[],
    )
    db.add(quest)
    await db.commit()
    await db.refresh(quest)
    return quest


# ---------------------------------------------------------------------------
# GET /quests/{profile_id}/active — active quests, priority then started_at
# ---------------------------------------------------------------------------

@router.get("/quests/{profile_id}/active", response_model=List[QuestSchema])
async def get_active_quests(profile_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Quest)
        .where(Quest.profile_id == profile_id, Quest.status == "active")
        .order_by(Quest.started_at.asc())
    )
    quests = list(result.scalars().all())
    # Sort by priority in Python (Critical → High → Medium → Low) then started_at
    quests.sort(key=lambda q: (PRIORITY_ORDER.get(q.priority, 9), q.started_at))
    return quests


# ---------------------------------------------------------------------------
# GET /quests/{profile_id}/completed — completed quests, newest first
# ---------------------------------------------------------------------------

@router.get("/quests/{profile_id}/completed", response_model=List[QuestSchema])
async def get_completed_quests(profile_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Quest)
        .where(Quest.profile_id == profile_id, Quest.status == "completed")
        .order_by(desc(Quest.completed_at))
    )
    return list(result.scalars().all())


# ---------------------------------------------------------------------------
# GET /quests/{profile_id}/recommended
# Computed fresh each call — NOT persisted.
# Fetches last 3 GapAnalysisLog entries, extracts all roadmap items,
# dedupes by topic (case-insensitive), excludes topics already in
# active or completed quests for this profile.
# ---------------------------------------------------------------------------

@router.get("/quests/{profile_id}/recommended", response_model=List[RecommendedQuestItem])
async def get_recommended_quests(profile_id: str, db: AsyncSession = Depends(get_db)):
    # 1. Last 3 analysis logs for this profile
    logs_result = await db.execute(
        select(GapAnalysisLog)
        .where(GapAnalysisLog.profile_id == profile_id)
        .order_by(desc(GapAnalysisLog.created_at))
        .limit(3)
    )
    logs = list(logs_result.scalars().all())

    # 2. Existing active + completed quest topics for this profile (abandoned excluded)
    existing_result = await db.execute(
        select(Quest.topic)
        .where(
            Quest.profile_id == profile_id,
            Quest.status.in_(["active", "completed"]),
        )
    )
    existing_topics = {t.lower().strip() for (t,) in existing_result.all()}

    # 3. Walk logs, extract roadmap items, dedupe by topic
    seen_topics: set[str] = set()
    recommendations: list[RecommendedQuestItem] = []

    for log in logs:
        result_data = log.analysis_result
        if not result_data:
            continue
        target_role = result_data.get("target_role", "")
        roadmap = result_data.get("learning_roadmap", [])

        for item in roadmap:
            topic_key = item.get("topic", "").lower().strip()
            if not topic_key:
                continue
            # Skip if already a quest (active/completed) or already seen this pass
            if topic_key in existing_topics or topic_key in seen_topics:
                continue
            seen_topics.add(topic_key)
            recommendations.append(
                RecommendedQuestItem(
                    topic=item.get("topic", ""),
                    source_role=target_role,
                    priority=item.get("priority", "Medium"),
                    target_weeks=item.get("estimated_weeks", 2),
                    justification=item.get("justification", ""),
                    source_analysis_log_id=log.id,
                )
            )

    # Sort by priority
    recommendations.sort(key=lambda r: PRIORITY_ORDER.get(r.priority, 9))
    return recommendations


# ---------------------------------------------------------------------------
# PATCH /quests/{quest_id}/progress — append a progress note
# ---------------------------------------------------------------------------

@router.patch("/quests/{quest_id}/progress", response_model=QuestSchema)
async def add_progress(
    quest_id: str,
    payload: QuestProgressRequest,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Quest).where(Quest.id == quest_id))
    quest = result.scalar_one_or_none()
    if quest is None:
        raise HTTPException(status_code=404, detail="Quest not found.")

    note_entry = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "note": payload.note,
    }
    # JSONB mutation must be reassigned for SQLAlchemy to detect the change
    quest.progress_notes = (quest.progress_notes or []) + [note_entry]
    await db.commit()
    await db.refresh(quest)
    return quest


# ---------------------------------------------------------------------------
# PATCH /quests/{quest_id}/complete — mark quest done
# ---------------------------------------------------------------------------

@router.patch("/quests/{quest_id}/complete", response_model=QuestSchema)
async def complete_quest(quest_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Quest).where(Quest.id == quest_id))
    quest = result.scalar_one_or_none()
    if quest is None:
        raise HTTPException(status_code=404, detail="Quest not found.")

    quest.status = "completed"
    quest.completed_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(quest)
    return quest


# ---------------------------------------------------------------------------
# PATCH /quests/{quest_id}/abandon — soft-hide quest
# ---------------------------------------------------------------------------

@router.patch("/quests/{quest_id}/abandon", response_model=QuestSchema)
async def abandon_quest(quest_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Quest).where(Quest.id == quest_id))
    quest = result.scalar_one_or_none()
    if quest is None:
        raise HTTPException(status_code=404, detail="Quest not found.")

    quest.status = "abandoned"
    await db.commit()
    await db.refresh(quest)
    return quest
