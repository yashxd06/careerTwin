from dotenv import load_dotenv
load_dotenv()

from contextlib import asynccontextmanager
from fastapi import FastAPI
from app.routers import analysis
from app.api.v1 import profiles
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
        await conn.run_sync(Base.metadata.create_all)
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

app.include_router(analysis.router, prefix="/api/v1")
app.include_router(profiles.router, prefix="/api/v1")
app.include_router(recommend.router, prefix="/api/v1")
