import asyncio
import os
import sys

# Ensure the project root is in sys.path so app imports work when run as `python scripts/ingest_jobs.py`
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from dotenv import load_dotenv
load_dotenv()

from google.genai import types
from google import genai
from tenacity import retry, wait_exponential, stop_after_attempt
from sqlalchemy.future import select

from app.db.session import engine, AsyncSessionLocal
from app.models.database import JobRecord
from app.services.dataset_service import load_all_valid_jobs

# Use Tenacity to add retry logic
@retry(wait=wait_exponential(min=1, max=10), stop=stop_after_attempt(5))
async def get_embeddings_with_retry(client, text):
    # text-embedding-004 was deprecated/retired in 2026. Switching to gemini-embedding-001.
    # Restoring the EmbedContentConfig to strictly pin the vector to 768 dimensions to match DB schema.
    return await client.aio.models.embed_content(
        model='gemini-embedding-001',
        contents=text,
        config=types.EmbedContentConfig(
            output_dimensionality=768,
            task_type="RETRIEVAL_DOCUMENT"
        )
    )

async def main():
    # 1. Setup & Data
    print("Loading dataset...")
    ingestion_result = load_all_valid_jobs()
    valid_jobs = ingestion_result.valid_jobs
    if not valid_jobs:
        print("No valid jobs found to ingest.")
        return

    # 2. Resume Logic
    print("Querying existing jobs in DB...")
    async with AsyncSessionLocal() as session:
        result = await session.execute(select(JobRecord.id))
        existing_ids = set(row[0] for row in result.all())
    
    jobs_to_process = []
    seen_ids = set(existing_ids)
    for job in valid_jobs:
        job_id_str = str(job.JobID)
        if job_id_str not in seen_ids:
            jobs_to_process.append(job)
            seen_ids.add(job_id_str)
    
    if not jobs_to_process:
        print("All jobs are already in the database. Exiting gracefully.")
        return
        
    print(f"Found {len(jobs_to_process)} jobs to ingest (skipping {len(valid_jobs) - len(jobs_to_process)} existing or duplicate).")

    # Initialize Gemini client
    client = genai.Client()

    # 3. Batching & API
    batch_size = 50
    for i in range(0, len(jobs_to_process), batch_size):
        batch = jobs_to_process[i : i + batch_size]
        
        print(f"Processing batch {i//batch_size + 1}/{(len(jobs_to_process) + batch_size - 1)//batch_size} ({len(batch)} jobs)...")
        
        try:
            # Reconstruct the response object so the DB logic below works unmodified
            class MockResponse: pass
            response = MockResponse()
            response.embeddings = []
            
            # Process sequentially to strictly respect free tier rate limits
            for job in batch:
                resp = await get_embeddings_with_retry(client, job.description_text)
                response.embeddings.append(resp.embeddings[0])
                # Small sleep to prevent API throttling
                await asyncio.sleep(1)
            
        except Exception as e:
            # Tenacity wraps the exception in a RetryError, let's extract the real error
            underlying_error = e
            if hasattr(e, 'last_attempt') and e.last_attempt is not None:
                underlying_error = e.last_attempt.exception()
                
            print(f"Failed to get embeddings for batch starting at index {i}: {underlying_error}")
            if hasattr(underlying_error, 'message'):
                print(f"Error details: {underlying_error.message}")
            if hasattr(underlying_error, 'code'):
                print(f"Error code: {underlying_error.code}")
                
            print(f"Job IDs in failed batch: {[job.JobID for job in batch]}")
            print("Aborting ingestion script.")
            import sys
            sys.exit(1)
            
        # 4. Validation
        if len(response.embeddings) != len(batch):
            print(f"Embedding count mismatch! Expected {len(batch)}, got {len(response.embeddings)}")
            print(f"Job IDs in failed batch: {[job.JobID for job in batch]}")
            print("Aborting ingestion script.")
            import sys
            sys.exit(1)
            
        # 5. Commit & Mapping
        async with AsyncSessionLocal() as session:
            job_records = []
            for job, embedding_data in zip(batch, response.embeddings):
                record = JobRecord(
                    id=str(job.JobID),
                    title=job.Title,
                    description_text=job.description_text,
                    embedding=embedding_data.values,
                )
                job_records.append(record)
                
            session.add_all(job_records)
            await session.commit()
            
        print(f"Committed {len(job_records)} jobs to DB.")
        
        # Add sleep to avoid rate limits
        await asyncio.sleep(0.5)

    print("Ingestion complete.")

if __name__ == "__main__":
    asyncio.run(main())
