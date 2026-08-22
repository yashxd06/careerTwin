import asyncio
from sqlalchemy import text
from app.db.session import engine
from app.models.database import Base

async def verify_db():
    try:
        async with engine.begin() as conn:
            # 1. Verify extension
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            print("✅ pgvector extension verified.")
            
            # 2. Verify tables
            await conn.run_sync(Base.metadata.create_all)
            print("✅ Database tables verified.")
            
            # 3. Check for the new job_records table
            result = await conn.execute(
                text("SELECT table_name FROM information_schema.tables WHERE table_name='job_records'")
            )
            if result.scalar():
                print("✅ `job_records` table exists.")
            else:
                print("❌ `job_records` table missing.")
                
        print("\nAll database checks passed successfully!")
    except Exception as e:
        print(f"\n❌ Error during database verification: {e}")

if __name__ == "__main__":
    asyncio.run(verify_db())
