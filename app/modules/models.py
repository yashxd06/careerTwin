import uuid
from datetime import datetime, timezone
from typing import List, Optional, Any

from sqlalchemy import String, Float, Integer, ForeignKey, JSON
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID, JSONB

class Base(DeclarativeBase):
    pass

class CandidateProfile(Base):
    __tablename__ = 'candidate_profiles'

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.now(timezone.utc))
    degree: Mapped[str] = mapped_column(String)
    cgpa: Mapped[float] = mapped_column(Float)
    github_repos: Mapped[int] = mapped_column(Integer)
    skills: Mapped[list[str]] = mapped_column(JSON().with_variant(JSONB, "postgresql"))
    target_roles: Mapped[list[str]] = mapped_column(JSON().with_variant(JSONB, "postgresql"))

    gap_analysis_logs: Mapped[List["GapAnalysisLog"]] = relationship(
        back_populates="candidate", cascade="all, delete-orphan"
    )


class GapAnalysisLog(Base):
    __tablename__ = 'gap_analysis_logs'

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    candidate_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('candidate_profiles.id'))
    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.now(timezone.utc))
    target_role: Mapped[str] = mapped_column(String)
    readiness_band: Mapped[str] = mapped_column(String)
    analysis_confidence: Mapped[str] = mapped_column(String)
    analysis_data: Mapped[dict[str, Any]] = mapped_column(JSON().with_variant(JSONB, "postgresql"))

    candidate: Mapped["CandidateProfile"] = relationship(back_populates="gap_analysis_logs")
