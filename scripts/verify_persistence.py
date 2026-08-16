"""
scripts/verify_persistence.py
------------------------------
Standalone in-memory DB verification script.

Uses StaticPool so all async connections share the same in-memory SQLite
instance (prevents "no such table" errors across multiple connections).

Run:
    python scripts/verify_persistence.py
"""
import asyncio
import sys
import os

# Ensure the project root is on the path so `app.*` imports resolve
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

# Load .env before importing app modules that depend on env vars
from dotenv import load_dotenv
load_dotenv()

from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.pool import StaticPool
from fastapi.testclient import TestClient

from app.models.database import Base
from app.db.session import get_db
from app.main import app


# ---------------------------------------------------------------------------
# In-memory test engine -- StaticPool keeps a single connection for all async
# operations, preventing "no such table" errors in in-memory SQLite.
# ---------------------------------------------------------------------------
test_engine = create_async_engine(
    "sqlite+aiosqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)

TestSessionLocal = async_sessionmaker(
    bind=test_engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)


async def create_test_tables():
    """Create all ORM tables in the in-memory engine."""
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    print("[OK] Tables created in in-memory SQLite.")


async def get_test_db():
    """Override dependency that uses the in-memory session factory."""
    async with TestSessionLocal() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


def run_tests():
    # Override get_db so all router logic hits in-memory DB
    app.dependency_overrides[get_db] = get_test_db

    with TestClient(app, raise_server_exceptions=True) as client:

        # -- TEST 1: Create a dummy User + CandidateProfile --
        print("\n[TEST 1] POST /api/v1/profiles/ -- create profile with auto-user...")
        test_user_id = "test-user-00000000-0000-0000-0000-000000000001"
        create_payload = {
            "user_id": test_user_id,
            "current_skills": ["Python", "FastAPI"],
            "academic_background": "B.Sc. Computer Science",
        }
        resp = client.post("/api/v1/profiles/", json=create_payload)
        assert resp.status_code == 201, f"Expected 201, got {resp.status_code}: {resp.text}"
        profile_data = resp.json()
        profile_id = profile_data["id"]
        assert profile_data["user_id"] == test_user_id
        assert profile_data["current_skills"] == ["Python", "FastAPI"]
        print(f"  -> Profile created: {profile_id}")
        print("[PASS] Profile creation.")

        # -- TEST 2: GET history -- should be 200 with empty list --
        print("\n[TEST 2] GET /api/v1/profiles/{profile_id}/history -- expect 200 + []...")
        resp = client.get(f"/api/v1/profiles/{profile_id}/history")
        assert resp.status_code == 200, f"Expected 200, got {resp.status_code}: {resp.text}"
        history = resp.json()
        assert history == [], f"Expected empty list, got: {history}"
        print("[PASS] History endpoint returns 200 with empty list.")

        # -- TEST 3: analyze-gap with non-existent candidate_id -> 404 --
        print("\n[TEST 3] POST /api/v1/analyze-gap -- non-existent candidate_id -> expect 404...")
        gap_payload = {
            "candidate_id": "00000000-dead-beef-0000-000000000000",
            "target_job_id": "JOB-001",
            "current_skills": ["Python"],
            "academic_background": "None",
        }
        resp = client.post("/api/v1/analyze-gap", json=gap_payload)
        assert resp.status_code == 404, f"Expected 404, got {resp.status_code}: {resp.text}"
        detail = resp.json().get("detail", "")
        assert "profile" in detail.lower(), f"Unexpected detail: {detail}"
        print("[PASS] Non-existent candidate_id correctly returns 404.")

    # Cleanup
    app.dependency_overrides.clear()
    print("\n[ALL PASS] All persistence layer tests passed.\n")


async def main():
    await create_test_tables()
    run_tests()


if __name__ == "__main__":
    asyncio.run(main())
