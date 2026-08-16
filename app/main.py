from dotenv import load_dotenv
load_dotenv()

from contextlib import asynccontextmanager
from fastapi import FastAPI
from app.routers import analysis
from app.services.dataset_service import load_all_valid_jobs

@asynccontextmanager
async def lifespan(app: FastAPI):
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
