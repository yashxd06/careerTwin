"""
End-to-end verification for Phase 4: Gap Analysis Integration.

Tests the full HTTP pipeline using httpx.AsyncClient against the live FastAPI app:
  Step 1 — Seed (or reuse) a test CandidateProfile in the database.
  Step 2 — POST /recommend-roles → grab the top job_id.
  Step 3 — POST /analyze-gap with that job_id.
  Step 4 — Validate the GapAnalysisResponse and print a summary.

Run from the project root:
    python -m scripts.verify_end_to_end
"""

import asyncio
import os
import sys
import uuid

# Ensure the project root is in sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from dotenv import load_dotenv
load_dotenv()

import httpx
from sqlalchemy import select

from app.db.session import AsyncSessionLocal
from app.main import app
from app.models.database import CandidateProfile, User
from app.modules.schemas import GapAnalysisResponse

BASE_URL = "http://testserver"

# ---------------------------------------------------------------------------
# Seed helpers
# ---------------------------------------------------------------------------

async def _ensure_test_profile() -> str:
    """Return the ID of a usable test CandidateProfile, creating one if needed."""
    async with AsyncSessionLocal() as session:
        # Try to reuse an existing test profile
        result = await session.execute(
            select(CandidateProfile)
            .where(CandidateProfile.academic_background == "__e2e_test__")
            .limit(1)
        )
        existing = result.scalar_one_or_none()
        if existing:
            print(f"  ♻  Reusing existing test profile: {existing.id}")
            return existing.id

        # Create a fresh User + CandidateProfile
        user_id = str(uuid.uuid4())
        profile_id = str(uuid.uuid4())

        user = User(id=user_id, email=f"{user_id}@e2e.test")
        session.add(user)
        await session.flush()

        profile = CandidateProfile(
            id=profile_id,
            user_id=user_id,
            current_skills=["Python", "FastAPI", "SQL", "REST APIs", "Docker"],
            academic_background="__e2e_test__",
        )
        session.add(profile)
        await session.commit()
        print(f"  ✅ Created test profile: {profile_id}")
        return profile_id


# ---------------------------------------------------------------------------
# Main verification flow
# ---------------------------------------------------------------------------

async def main():
    print("=" * 60)
    print("Phase 4 — End-to-End Verification")
    print("=" * 60)

    # Step 1: Seed profile
    print("\nStep 1 — Seeding test CandidateProfile...")
    profile_id = await _ensure_test_profile()

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url=BASE_URL
    ) as client:

        # Step 2: Recommend roles
        print(f"\nStep 2 — POST /api/v1/recommend-roles (candidate_id={profile_id})")
        rec_resp = await client.post(
            "/api/v1/recommend-roles",
            json={"candidate_id": profile_id},
        )
        assert rec_resp.status_code == 200, (
            f"❌ /recommend-roles returned {rec_resp.status_code}:\n{rec_resp.text}"
        )
        recommendations = rec_resp.json()
        assert len(recommendations) > 0, "❌ Recommendations list is empty — is job_records populated?"

        top_job = recommendations[0]
        top_job_id = top_job["id"]
        print(f"  ✅ Status 200 — {len(recommendations)} recommendations returned.")
        print(f"  🏆 Top match: '{top_job['title']}' (id={top_job_id}, score={top_job['similarity_score']})")

        # Step 3: Gap analysis
        print(f"\nStep 3 — POST /api/v1/analyze-gap (target_job_id={top_job_id})")
        gap_resp = await client.post(
            "/api/v1/analyze-gap",
            json={"candidate_id": profile_id, "target_job_id": top_job_id},
        )
        assert gap_resp.status_code == 200, (
            f"❌ /analyze-gap returned {gap_resp.status_code}:\n{gap_resp.text}"
        )
        print(f"  ✅ Status 200 — Gap analysis received.")

        # Step 4: Validate schema + print summary
        print(f"\nStep 4 — Validating response against GapAnalysisResponse schema...")
        try:
            analysis = GapAnalysisResponse.model_validate(gap_resp.json())
        except Exception as e:
            raise AssertionError(f"❌ Response failed GapAnalysisResponse validation: {e}")

        print(f"  ✅ Schema validation passed.")
        print()
        print("─" * 60)
        print(f"  Target Role         : {analysis.target_role}")
        print(f"  Readiness Band      : {analysis.readiness_band}")
        print(f"  Analysis Confidence : {analysis.analysis_confidence}")
        print()
        print(f"  Learning Roadmap ({len(analysis.learning_roadmap)} items):")
        for item in analysis.learning_roadmap:
            print(f"    [{item.priority:8s}] {item.topic} — ~{item.estimated_weeks}w")
        print("─" * 60)

    print()
    print("🎉 All assertions passed — Phase 4 end-to-end pipeline is working correctly.")


if __name__ == "__main__":
    asyncio.run(main())
