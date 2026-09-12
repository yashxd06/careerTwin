"""
Interview service — LLM generation and grading logic.

Two public async functions:
  generate_interview_questions(skill, difficulty) -> LLMQuestionResponse
  grade_interview(questions, answers)             -> GradingResponse

LLM calls use gemini-2.5-flash with high max_output_tokens so 10 questions
(including code snippets) are never truncated. Both calls have retry-with-backoff
(up to 2 retries). Parsing is defensive: strips markdown fences, try/catch JSON.
"""
import asyncio
import json
import re
from typing import Dict, List

from fastapi import HTTPException
from google import genai

from app.modules.interview_schemas import (
    GradingResponse,
    GradingResultItem,
    InterviewQuestion,
    LLMQuestionResponse,
)

client = genai.Client()
_MODEL = "gemini-3.6-flash"
_MAX_RETRIES = 2


def _strip_fences(text: str) -> str:
    """Remove markdown code fences (```json … ``` or ``` … ```)."""
    text = text.strip()
    text = re.sub(r"^```[a-zA-Z]*\n?", "", text)
    text = re.sub(r"\n?```$", "", text)
    return text.strip()


def _validate_questions(data: dict) -> LLMQuestionResponse:
    """Parse and validate the LLM generation response against the schema."""
    return LLMQuestionResponse(**data)


# ---------------------------------------------------------------------------
# Question generation
# ---------------------------------------------------------------------------

_DIFFICULTY_GUIDANCE = {
    "beginner": (
        "Target someone just starting out."
        " Cover core definitions, basic terminology, and foundational concepts."
        " Questions should be straightforward. MCQ distractors should be clearly wrong to anyone with basic knowledge."
    ),
    "intermediate": (
        "Target someone who has learned the basics and is building confidence."
        " Cover slightly deeper concepts, common use cases, and simple application of knowledge."
        " Avoid advanced edge cases or nuanced trade-offs. MCQ distractors should be plausible but not tricky."
    ),
    "pro": (
        "Target someone with hands-on practical experience."
        " Cover real-world application, common patterns, and practical trade-offs."
        " MCQ distractors should be plausible and require solid understanding to distinguish."
    ),
}

_GENERATION_PROMPT = """\
You are an expert interviewer. Your task:
1. Validate whether the skill is a real, recognisable skill or subject area.
2. If valid, generate exactly {num_questions} {difficulty}-level questions for it.

Skill: {skill}
Difficulty guidance: {difficulty_guidance}

Output a single JSON object — no extra text, no markdown fences:
{{
  "isValidSkill": boolean,
  "invalidReason": string | null,
  "isCodingSkill": boolean,
  "questions": [
    {{
      "id": "q1",
      "type": "mcq" | "fill_blank" | "code_mcq" | "code_fill_blank",
      "skill": "{skill}",
      "prompt": string,
      "codeSnippet": string | null,
      "options": [string, string, string, string] | null,
      "correctIndex": number | null,
      "acceptedAnswers": [string] | null,
      "marks": 1
    }}
  ]
}}

CRITICAL RULES:
- invalidReason: short user-facing message if isValidSkill is false, null otherwise. questions must be [] if invalid.
- isCodingSkill: true ONLY for programming languages, frameworks, dev tools, databases, CS algorithms, shell scripting (e.g. Python, React, SQL, Docker, Git). false for everything else — including math, statistics, physics, finance, design, management, communication, marketing, writing, etc.
- If isCodingSkill is FALSE: ONLY use "mcq" or "fill_blank" types. "code_mcq", "code_fill_blank", and codeSnippet are STRICTLY FORBIDDEN.
- If isCodingSkill is TRUE: use a mix of all four types as appropriate.
- options + correctIndex required for mcq/code_mcq; null otherwise.
- acceptedAnswers required for fill_blank/code_fill_blank; null otherwise.
- Use at least 2 different question types across the set.
- marks: always 1.
"""


async def generate_interview_questions(skill: str, difficulty: str = "intermediate", num_questions: int = 10) -> LLMQuestionResponse:
    """
    Single LLM call: validates skill + generates questions.
    Retries up to _MAX_RETRIES times on parse/validation failure.
    """
    diff_key = difficulty.lower() if difficulty.lower() in _DIFFICULTY_GUIDANCE else "intermediate"
    prompt = _GENERATION_PROMPT.format(
        skill=skill,
        difficulty=diff_key,
        difficulty_guidance=_DIFFICULTY_GUIDANCE[diff_key],
        num_questions=num_questions,
    )
    last_error: Exception | None = None

    for attempt in range(_MAX_RETRIES + 1):
        try:
            response = await client.aio.models.generate_content(
                model=_MODEL,
                contents=prompt,
                config={
                    "max_output_tokens": 4096,
                    "temperature": 0.5,
                },
            )
            raw = _strip_fences(response.text or "")
            data = json.loads(raw)
            validated = _validate_questions(data)
            return validated

        except (json.JSONDecodeError, ValueError, TypeError, KeyError) as e:
            last_error = e
            raw_preview = (response.text or "")[:300] if "response" in dir() else "no response"
            print(f"[interview_service] Generation attempt {attempt + 1} parse error: {e}")
            print(f"[interview_service] Raw preview: {raw_preview}")
            if attempt < _MAX_RETRIES:
                await asyncio.sleep(1.0)

        except Exception as e:
            last_error = e
            print(f"[interview_service] Generation attempt {attempt + 1} API error: {e}")
            if attempt < _MAX_RETRIES:
                await asyncio.sleep(1.0)

    raise HTTPException(
        status_code=500,
        detail=f"Failed to generate interview questions after {_MAX_RETRIES + 1} attempts. Last error: {last_error}",
    )


# ---------------------------------------------------------------------------
# Grading
# ---------------------------------------------------------------------------

def _grade_locally(
    question: InterviewQuestion,
    user_answer: str,
) -> tuple[bool, str]:
    """
    Grade MCQ and exact-match fill-blank locally.
    Returns (is_correct, correct_answer_string).
    """
    q_type = question.type
    ua = user_answer.strip()

    if q_type in ("mcq", "code_mcq"):
        # user_answer is the index as a string (e.g. "0", "2")
        try:
            idx = int(ua)
            is_correct = idx == question.correctIndex
        except ValueError:
            is_correct = False
        correct = (
            question.options[question.correctIndex]
            if question.options and question.correctIndex is not None
            else ""
        )
        return is_correct, correct

    if q_type in ("fill_blank", "code_fill_blank"):
        accepted = [a.lower().strip() for a in (question.acceptedAnswers or [])]
        is_correct = ua.lower() in accepted
        correct = question.acceptedAnswers[0] if question.acceptedAnswers else ""
        return is_correct, correct

    return False, ""


# Only incorrect answers (or unanswered) are sent here for explanation
_GRADING_PROMPT = """\
You are an expert interviewer writing feedback for a mock interview.
For each INCORRECT question below, provide:
- isCorrect: false (all items here are wrong/unanswered)
- correctAnswer: concise ideal answer (1 phrase or short sentence)
- explanation: 2–3 sentences that (a) explain WHY the candidate's answer is wrong, (b) clarify the correct concept, (c) optionally mention a common misconception. Do NOT just repeat the correct answer.

Output a JSON array ONLY — no extra text, no markdown fences:
[{{"id": "q_id", "isCorrect": false, "correctAnswer": "string", "explanation": "string"}}]

Incorrect questions:
{questions_json}
"""


async def grade_interview(
    questions: List[dict],
    answers: Dict[str, str],
) -> GradingResponse:
    """
    Grading strategy:
    1. Locally grade ALL questions (deterministic for MCQ; exact-match for fill_blank).
    2. Send ONLY wrong/unanswered questions to LLM for a concise explanation.
       Correct answers get no LLM call — saves tokens and latency.
    """
    parsed_questions = [InterviewQuestion(**q) for q in questions]

    # --- Deterministic local pass ---
    local_results: Dict[str, tuple[bool, str]] = {}
    for q in parsed_questions:
        ua = answers.get(q.id, "")
        is_correct, correct = _grade_locally(q, ua)
        local_results[q.id] = (is_correct, correct)

    # --- Identify which need LLM explanation ---
    # fill_blank that failed exact match also need re-grading (fuzzy)
    needs_llm: List[dict] = []
    for q in parsed_questions:
        ua = answers.get(q.id, "")
        local_is_correct, local_correct_ans = local_results[q.id]

        # MCQs are always locally definitive — only wrong ones need explanation
        if q.type in ("mcq", "code_mcq") and not local_is_correct:
            display_ua = ua
            if q.options:
                try:
                    display_ua = q.options[int(ua)]
                except (ValueError, IndexError):
                    pass
            correct_str = (
                q.options[q.correctIndex]
                if q.options and q.correctIndex is not None else ""
            )
            needs_llm.append({
                "id": q.id,
                "type": q.type,
                "prompt": q.prompt,
                "codeSnippet": q.codeSnippet,
                "candidateAnswer": display_ua or "(No answer)",
                "expectedCorrectAnswer": correct_str,
            })
        elif q.type in ("fill_blank", "code_fill_blank") and not local_is_correct:
            # Exact match failed — let LLM do fuzzy grade + explanation
            needs_llm.append({
                "id": q.id,
                "type": q.type,
                "prompt": q.prompt,
                "codeSnippet": q.codeSnippet,
                "candidateAnswer": ua or "(No answer)",
                "expectedCorrectAnswer": local_correct_ans,
            })

    # --- LLM pass: only for wrong/unanswered ---
    llm_results: Dict[str, dict] = {}
    if needs_llm:
        prompt = _GRADING_PROMPT.format(questions_json=json.dumps(needs_llm, indent=2))
        last_error: Exception | None = None
        for attempt in range(_MAX_RETRIES + 1):
            try:
                response = await client.aio.models.generate_content(
                    model=_MODEL,
                    contents=prompt,
                    config={"max_output_tokens": 2048, "temperature": 0.3},
                )
                raw = _strip_fences(response.text or "")
                for item in json.loads(raw):
                    llm_results[item["id"]] = item
                break
            except (json.JSONDecodeError, ValueError, KeyError) as e:
                last_error = e
                print(f"[interview_service] Grading attempt {attempt + 1} parse error: {e}")
                if attempt < _MAX_RETRIES:
                    await asyncio.sleep(1.0)
            except Exception as e:
                last_error = e
                print(f"[interview_service] Grading attempt {attempt + 1} API error: {e}")
                if attempt < _MAX_RETRIES:
                    await asyncio.sleep(1.0)

    # --- Build final results ---
    results: List[GradingResultItem] = []
    total = 0

    for q in parsed_questions:
        ua = answers.get(q.id, "")
        local_is_correct, local_correct_ans = local_results[q.id]

        # Display user answer (resolve MCQ index → option text)
        display_ua = ua
        if q.type in ("mcq", "code_mcq") and q.options:
            try:
                display_ua = q.options[int(ua)]
            except (ValueError, IndexError):
                pass

        llm_item = llm_results.get(q.id, {})

        if q.type in ("mcq", "code_mcq"):
            is_correct = local_is_correct
            correct_ans = local_correct_ans
        else:
            # For fill_blank: exact match wins; else trust LLM
            if local_is_correct:
                is_correct = True
                correct_ans = local_correct_ans
            else:
                is_correct = llm_item.get("isCorrect", False)
                correct_ans = llm_item.get("correctAnswer") or local_correct_ans

        # Explanation: empty string for correct (shown in UI as just a green tick)
        # Only set for wrong answers via LLM
        if is_correct:
            explanation = ""
        else:
            explanation = llm_item.get("explanation", "")
            if not explanation:
                explanation = f"The correct answer is: {correct_ans}" if correct_ans else "Incorrect."

        if is_correct:
            total += 1

        results.append(
            GradingResultItem(
                id=q.id,
                userAnswer=display_ua,
                isCorrect=is_correct,
                correctAnswer=correct_ans,
                explanation=explanation,
            )
        )

    return GradingResponse(totalScore=total, results=results)

