"""
Pydantic schemas for the Mock Interview feature.

These are intentionally kept separate from the main schemas.py to avoid
polluting the existing module with interview-specific types.
"""
from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict


# ---------------------------------------------------------------------------
# Request schemas
# ---------------------------------------------------------------------------

class InterviewGenerateRequest(BaseModel):
    profile_id: str
    skill: str
    difficulty: str = "intermediate"  # "beginner" | "intermediate" | "pro"
    num_questions: int = 10  # 5 | 10 | 15


class InterviewStateUpdate(BaseModel):
    """PATCH body — partial state update as user navigates questions."""
    answers: Dict[str, str]
    current_question_index: int


# ---------------------------------------------------------------------------
# LLM question schema (mirrors the JSON contract exactly)
# ---------------------------------------------------------------------------

class InterviewQuestion(BaseModel):
    id: str
    type: Literal["mcq", "fill_blank", "code_mcq", "code_fill_blank"]
    skill: str
    prompt: str
    codeSnippet: Optional[str] = None
    options: Optional[List[str]] = None
    correctIndex: Optional[int] = None
    acceptedAnswers: Optional[List[str]] = None
    marks: int = 1


class LLMQuestionResponse(BaseModel):
    """Full shape the LLM must return for question generation."""
    isValidSkill: bool
    invalidReason: Optional[str] = None
    questions: List[InterviewQuestion]


# ---------------------------------------------------------------------------
# Grading schemas
# ---------------------------------------------------------------------------

class GradingResultItem(BaseModel):
    id: str
    userAnswer: str
    isCorrect: bool
    correctAnswer: str
    explanation: str


class GradingResponse(BaseModel):
    totalScore: int
    results: List[GradingResultItem]


# ---------------------------------------------------------------------------
# Response schemas (ORM → JSON)
# ---------------------------------------------------------------------------

class MockInterviewAttemptSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    profile_id: str
    skill: str
    status: str
    questions: Optional[List[Any]]
    answers: Optional[Dict[str, str]]
    current_question_index: int
    score: Optional[int]
    grading_result: Optional[Any]
    created_at: datetime
    completed_at: Optional[datetime]


class PastScoreItem(BaseModel):
    """Lightweight projection for the Past Scores section on the skill input step."""
    skill: str
    score: int
    total_questions: int = 10
    completed_at: datetime

