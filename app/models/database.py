from datetime import datetime, timezone
from typing import Optional, List

from sqlalchemy import String, DateTime, ForeignKey, Integer
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship
from pgvector.sqlalchemy import Vector


class Base(DeclarativeBase):
    pass


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------

class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    email: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    name: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    # Phase 7: preset image filenames only — path resolved on the frontend
    avatar_id: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    banner_id: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    # One-to-many: User → CandidateProfile
    profiles: Mapped[List["CandidateProfile"]] = relationship(
        "CandidateProfile",
        back_populates="user",
        cascade="all, delete-orphan",
    )


class CandidateProfile(Base):
    __tablename__ = "candidate_profiles"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String, ForeignKey("users.id"), nullable=False, index=True
    )
    current_skills: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    academic_background: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    # Many-to-one: CandidateProfile → User
    user: Mapped["User"] = relationship("User", back_populates="profiles")

    # One-to-many: CandidateProfile → GapAnalysisLog
    gap_analysis_logs: Mapped[List["GapAnalysisLog"]] = relationship(
        "GapAnalysisLog",
        back_populates="profile",
        cascade="all, delete-orphan",
    )

    # One-to-many: CandidateProfile → MockInterviewAttempt
    interview_attempts: Mapped[List["MockInterviewAttempt"]] = relationship(
        "MockInterviewAttempt",
        back_populates="profile",
        cascade="all, delete-orphan",
    )


class GapAnalysisLog(Base):
    __tablename__ = "gap_analysis_logs"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    profile_id: Mapped[str] = mapped_column(
        String, ForeignKey("candidate_profiles.id"), nullable=False, index=True
    )
    target_job_id: Mapped[str] = mapped_column(String, nullable=False)
    analysis_result: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    # Many-to-one: GapAnalysisLog → CandidateProfile
    profile: Mapped["CandidateProfile"] = relationship(
        "CandidateProfile", back_populates="gap_analysis_logs"
    )


class JobRecord(Base):
    __tablename__ = "job_records"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    title: Mapped[str] = mapped_column(String, nullable=False)
    department: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    description_text: Mapped[str] = mapped_column(String, nullable=False)
    embedding: Mapped[List[float]] = mapped_column(Vector(768))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )


class Quest(Base):
    """
    Tracks a single learning topic that a user has committed to working on.
    Created from a RoadmapModel item in a GapAnalysisLog entry.

    Status semantics (shared contract with AI mentor):
      active    — user is currently working on this topic
      completed — user marked it done; appears in completed list
      abandoned — soft-hidden; excluded from active/completed/recommended
    """
    __tablename__ = "quests"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    profile_id: Mapped[str] = mapped_column(
        String, ForeignKey("candidate_profiles.id"), nullable=False, index=True
    )
    source_analysis_log_id: Mapped[str] = mapped_column(
        String, ForeignKey("gap_analysis_logs.id"), nullable=False
    )
    topic: Mapped[str] = mapped_column(String, nullable=False)
    source_role: Mapped[str] = mapped_column(String, nullable=False)
    priority: Mapped[str] = mapped_column(String, nullable=False)
    target_weeks: Mapped[int] = mapped_column(nullable=False)
    justification: Mapped[str] = mapped_column(String, nullable=False)
    status: Mapped[str] = mapped_column(String, nullable=False, default="active")
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # List of {timestamp: str, note: str} objects — append-only via PATCH /progress
    progress_notes: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)


class MockInterviewAttempt(Base):
    """
    Tracks a single mock interview attempt (in-progress or completed).

    Only one in-progress attempt is allowed per profile at a time.
    Enforced at the application layer (not via DB constraint).

    status: "in_progress" | "completed"
    questions: full question set generated by LLM (list of question objects)
    answers: {question_id: answer_string} — updated as user navigates
    current_question_index: last question the user was on (0-indexed)
    score: final score out of 10 (null until completed)
    grading_result: full grading response from the batch grade call (null until completed)
    """
    __tablename__ = "mock_interview_attempts"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    profile_id: Mapped[str] = mapped_column(
        String, ForeignKey("candidate_profiles.id"), nullable=False, index=True
    )
    skill: Mapped[str] = mapped_column(String, nullable=False)
    status: Mapped[str] = mapped_column(String, nullable=False, default="in_progress")
    questions: Mapped[Optional[list]] = mapped_column(JSONB, nullable=True)
    answers: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True, default=dict)
    current_question_index: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    grading_result: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    # Many-to-one: MockInterviewAttempt → CandidateProfile
    profile: Mapped["CandidateProfile"] = relationship(
        "CandidateProfile", back_populates="interview_attempts"
    )

