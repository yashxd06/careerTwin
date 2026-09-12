import asyncio
import os
import sys

# Ensure the project root is in sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from dotenv import load_dotenv
load_dotenv()

from sqlalchemy import select, func

from app.db.session import AsyncSessionLocal
from app.models.database import JobRecord

from google import genai
from google.genai import types


async def get_top5_job_ids(profile_text: str, label: str) -> list[dict]:
    """Embed a profile text string and return the top 5 matching JobRecord dicts."""
    client = genai.Client()
    response = await client.aio.models.embed_content(
        model="gemini-embedding-001",
        contents=profile_text,
        config=types.EmbedContentConfig(
            output_dimensionality=768,
            task_type="RETRIEVAL_QUERY",
        ),
    )
    candidate_vector = response.embeddings[0].values

    async with AsyncSessionLocal() as session:
        # Guard against empty table
        count_result = await session.execute(select(func.count()).select_from(JobRecord))
        if count_result.scalar() == 0:
            print(f"[{label}] ❌ job_records table is empty — run ingest_jobs.py first.")
            return []

        distance_col = JobRecord.embedding.cosine_distance(candidate_vector).label("distance")
        stmt = (
            select(JobRecord, distance_col)
            .order_by(distance_col.asc())
            .limit(5)
        )
        rows = await session.execute(stmt)
        results = rows.all()

    matches = [
        {
            "id": job.id,
            "title": job.title,
            "similarity_score": round(1.0 - float(distance), 4),
        }
        for job, distance in results
    ]
    return matches


async def main():
    PROFILE_A = ".NET developer with C#, ASP.NET, Entity Framework, 5+ years"
    PROFILE_B = "Graphic Designer with Adobe Photoshop, Illustrator, branding"
    PROFILE_C = "Fresher .NET developer, recent graduate, 0-1 years experience, basic C# and ASP.NET knowledge"

    # --- Profile A ---
    print("=" * 60)
    print("Profile A — Experienced .NET Developer (5+ yrs)")
    print("=" * 60)
    results_a = await get_top5_job_ids(PROFILE_A, "A")
    ids_a = set()
    for r in results_a:
        print(f"  [{r['similarity_score']:.4f}] {r['title']}  (id={r['id']})")
        ids_a.add(r["id"])

    # --- Profile B ---
    print()
    print("=" * 60)
    print("Profile B — Graphic Designer")
    print("=" * 60)
    results_b = await get_top5_job_ids(PROFILE_B, "B")
    ids_b = set()
    for r in results_b:
        print(f"  [{r['similarity_score']:.4f}] {r['title']}  (id={r['id']})")
        ids_b.add(r["id"])

    # --- Profile C ---
    print()
    print("=" * 60)
    print("Profile C — Fresher .NET Developer (0-1 yrs)")
    print("=" * 60)
    results_c = await get_top5_job_ids(PROFILE_C, "C")
    ids_c = set()
    for r in results_c:
        print(f"  [{r['similarity_score']:.4f}] {r['title']}  (id={r['id']})")
        ids_c.add(r["id"])

    # --- Assertions ---
    print()
    print("=" * 60)
    print("Assertions")
    print("=" * 60)

    # 1. Profile A tech roles
    tech_keywords = {"developer", "engineer", "software", ".net", "backend", "fullstack", "devops", "data"}
    a_titles_lower = [r["title"].lower() for r in results_a]
    assert any(any(kw in title for kw in tech_keywords) for title in a_titles_lower), (
        f"❌ Profile A returned no tech titles: {[r['title'] for r in results_a]}"
    )
    print(f"✅ Profile A returns tech/development roles.")

    # 2. Profile B design roles
    design_keywords = {"design", "graphic", "creative", "visual", "illustrat", "ux", "ui", "brand", "art"}
    b_titles_lower = [r["title"].lower() for r in results_b]
    assert any(any(kw in title for kw in design_keywords) for title in b_titles_lower), (
        f"❌ Profile B returned no design titles: {[r['title'] for r in results_b]}"
    )
    print(f"✅ Profile B returns design/creative roles.")

    # 3. Semantic separation between Developer and Designer
    overlap = ids_a & ids_b
    assert len(overlap) == 0, f"❌ Profile A and B share {len(overlap)} job(s): {overlap}"
    print(f"✅ Zero overlap between Profile A and Profile B.")

    # 4. Seniority Check (Profile A vs Profile C)
    print(f"\nSeniority Breakdown:")
    print(f"  Profile A (.NET Senior) Job IDs: {[r['id'] for r in results_a]}")
    print(f"  Profile C (.NET Fresher) Job IDs: {[r['id'] for r in results_c]}")

    print()
    print("🎉 Verification complete!")


if __name__ == "__main__":
    asyncio.run(main())
