from datetime import datetime
from typing import Any, List, Literal, Optional
from pydantic import BaseModel, Field, ConfigDict, computed_field, field_validator

class CompetencyModel(BaseModel):
    competency_name: str = Field(
        ...,
        description="The name of the core competency being evaluated (e.g., 'System Design')."
    )
    required_level: Literal["Beginner", "Intermediate", "Advanced", "Expert"] = Field(
        ...,
        description="The required proficiency level for the role."
    )
    candidate_level: Literal["Beginner", "Intermediate", "Advanced", "Expert"] = Field(
        ...,
        description="The candidate's assessed proficiency level."
    )
    status: Literal["Gap", "Met", "Exceeds", "Partial"] = Field(
        ...,
        description="The evaluation status of the competency."
    )
    missing_keywords: List[str] = Field(
        ...,
        description="A list of keywords related to the competency that were missing in the candidate's profile."
    )

class RoadmapModel(BaseModel):
    priority: Literal["Low", "Medium", "High", "Critical"] = Field(
        ...,
        description="The priority level of learning this topic."
    )
    topic: str = Field(
        ...,
        description="The topic or skill the candidate needs to learn."
    )
    estimated_weeks: int = Field(
        ...,
        description="Estimated time in weeks required to learn the topic."
    )
    justification: str = Field(
        ...,
        description="Reasoning for why this topic is recommended."
    )

class GapAnalysisResponse(BaseModel):
    target_role: str = Field(
        ...,
        description="The job role being analyzed against the candidate's profile."
    )
    readiness_band: Literal["Early Stage", "Developing", "Role Ready", "Highly Qualified"] = Field(
        ...,
        description="Qualitative evaluation of candidate readiness based on competency coverage."
    )
    analysis_confidence: Literal["Low", "Medium", "High"] = Field(
        ...,
        description="Confidence level based on the completeness of the candidate profile and job description data provided."
    )
    core_competencies: List[CompetencyModel] = Field(
        ...,
        description="A list of core competencies and their evaluation."
    )
    learning_roadmap: List[RoadmapModel] = Field(
        ...,
        description="A proposed learning roadmap to bridge any identified gaps."
    )
    ai_confidence_disclaimer: Literal["This analysis is AI-generated based on semantic matching and does not represent internal company hiring algorithms."] = Field(description="Must exactly match the literal disclaimer string.")

class JobDescriptionData(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    JobID: str
    Title: str = Field(...)
    ExperienceLevel: str
    YearsOfExperience: str
    Skills: List[str]
    Responsibilities: List[str]
    Keywords: List[str]
    
    @field_validator("JobID", mode="before")
    @classmethod
    def convert_job_id_to_str(cls, v):
        return str(v)
        
    @computed_field
    @property
    def description_text(self) -> str:
        skills_str = ", ".join(self.Skills) if self.Skills else "not specified"
        resp_str = ", ".join(self.Responsibilities) if self.Responsibilities else "not specified"
        
        return (f"This is a {self.Title} role at the {self.ExperienceLevel} level, "
                f"requiring {self.YearsOfExperience} years of experience. "
                f"Key skills required: {skills_str}. "
                f"Key responsibilities include: {resp_str}.")


# ---------------------------------------------------------------------------
# Persistence-layer schemas
# ---------------------------------------------------------------------------

class ProfileCreateSchema(BaseModel):
    user_id: str
    current_skills: List[str]
    academic_background: str


class ProfileUpdateSchema(BaseModel):
    current_skills: List[str]
    academic_background: str


class ProfileResponseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    current_skills: Any
    academic_background: Optional[str]
    created_at: datetime


class GapAnalysisLogResponseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    profile_id: str
    target_job_id: str
    analysis_result: Optional[Any]
    created_at: datetime


# ---------------------------------------------------------------------------
# Identity / onboarding schemas
# ---------------------------------------------------------------------------

class UserFindOrCreateRequest(BaseModel):
    name: str
    email: str


class UserSessionSchema(BaseModel):
    user_id: str
    profile_id: str
    email: str
    name: Optional[str]
    # Phase 7: nullable preset filenames; None = use frontend default
    avatar_id: Optional[str] = None
    banner_id: Optional[str] = None


class UserAppearanceRequest(BaseModel):
    avatar_id: Optional[str] = None
    banner_id: Optional[str] = None


# ---------------------------------------------------------------------------
# Quest schemas — shared contract with AI mentor (do not rename fields)
# ---------------------------------------------------------------------------

class QuestCreateRequest(BaseModel):
    profile_id: str
    source_analysis_log_id: str
    topic: str
    source_role: str
    priority: str
    target_weeks: int
    justification: str


class QuestProgressRequest(BaseModel):
    note: str


class QuestSchema(BaseModel):
    """ORM → JSON response for a persisted Quest."""
    model_config = ConfigDict(from_attributes=True)

    id: str
    profile_id: str
    source_analysis_log_id: str
    topic: str
    source_role: str
    priority: str
    target_weeks: int
    justification: str
    status: str
    started_at: datetime
    completed_at: Optional[datetime]
    progress_notes: List[Any]


class RecommendedQuestItem(BaseModel):
    """
    A roadmap item that hasn't been turned into a Quest yet.
    Computed fresh by GET /quests/{profile_id}/recommended — NOT persisted.
    """
    topic: str
    source_role: str
    priority: str
    target_weeks: int
    justification: str
    source_analysis_log_id: str
