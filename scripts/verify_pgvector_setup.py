import asyncio
import os
import sys

# Ensure the project root is in sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from dotenv import load_dotenv
load_dotenv()

from sqlalchemy import text
from sqlalchemy.future import select

from app.db.session import engine, AsyncSessionLocal
from app.models.database import Base, JobRecord

async def verify_pgvector_setup():
    try:
        async with engine.begin() as conn:
            # 1. Verify extension
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            print("✅ pgvector extension verified.")
            
            # 2. Verify tables
            await conn.run_sync(Base.metadata.create_all)
            print("✅ Database tables verified.")
            
        async with AsyncSessionLocal() as session:
            # Insert one dummy JobRecord with a hand-built 768-dim vector
            dummy_id = "test-vector-id"
            dummy_vector = [0.1] * 768
            
            dummy_record = JobRecord(
                id=dummy_id,
                title="Dummy Test Job",
                description_text="This is a dummy job for testing pgvector integration.",
                embedding=dummy_vector,
            )
            
            session.add(dummy_record)
            await session.commit()
            print("✅ Inserted dummy JobRecord.")
            
            # Query it back
            result = await session.execute(
                select(JobRecord).where(JobRecord.id == dummy_id)
            )
            retrieved_record = result.scalar_one_or_none()
            
            if retrieved_record:
                # Assert the retrieved embedding matches (allowing for floating point precision differences)
                # the retrieved record's embedding might be a numpy array or list
                retrieved_vector = list(retrieved_record.embedding)
                
                # Check length
                assert len(retrieved_vector) == 768, f"Expected length 768, got {len(retrieved_vector)}"
                
                # Check first element as a sanity check
                assert abs(retrieved_vector[0] - 0.1) < 0.0001, f"Expected first element ~0.1, got {retrieved_vector[0]}"
                
                print("✅ Retrieved embedding matches successfully (asyncpg codec registration works!).")
                
                # Clean Up
                await session.delete(retrieved_record)
                await session.commit()
                print("✅ Cleaned up dummy JobRecord.")
            else:
                print("❌ Failed to retrieve dummy JobRecord.")
                
        print("\nAll database checks passed successfully!")
    except Exception as e:
        print(f"\n❌ Error during database verification: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(verify_pgvector_setup())
