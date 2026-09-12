from dotenv import load_dotenv
load_dotenv()

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers import analysis
from app.api.v1 import profiles, users, quests, interview
from app.api.endpoints import recommend
from app.services.dataset_service import load_all_valid_jobs
from app.db.session import engine
from app.models.database import Base
from sqlalchemy import text

@asynccontextmanager
async def lifespan(app: FastAPI):
    # --- DB table initialisation ---
    async with engine.begin() as conn:
        await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        
        # create_all only creates missing tables — it does NOT alter existing ones.
        await conn.run_sync(Base.metadata.create_all)
        
        # Add the name column idempotently here so it works on already-provisioned DBs.
        await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS name VARCHAR"))
        # Phase 7: preset avatar/banner filename columns (store id only, path resolved on frontend)
        await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_id VARCHAR"))
        await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS banner_id VARCHAR"))
    print("Database tables created / verified.")

    # --- Dataset loading (unchanged) ---
    print("Loading job dataset...")
    try:
        ingestion_result = load_all_valid_jobs("data/jobs.json")
        print(f"Loaded {len(ingestion_result.valid_jobs)} jobs. Skipped {len(ingestion_result.skipped_records)} records.")
        app.state.dataset = ingestion_result.valid_jobs
    except Exception as e:
        print(f"Failed to load dataset: {e}")
        raise e
    yield

app = FastAPI(title="Career Digital Twin API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(analysis.router, prefix="/api/v1")
app.include_router(profiles.router, prefix="/api/v1")
app.include_router(users.router, prefix="/api/v1")
app.include_router(recommend.router, prefix="/api/v1")
app.include_router(quests.router, prefix="/api/v1")
app.include_router(interview.router, prefix="/api/v1")
