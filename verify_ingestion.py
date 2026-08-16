import json
import os
from app.services.dataset_service import load_all_valid_jobs

def verify():
    print("--- Verifying Dataset Ingestion ---")
    
    # Optional: we can create a mock jobs.json for this test if it doesn't exist
    if not os.path.exists("data/jobs.json"):
        print("data/jobs.json not found! Please ensure the dataset is placed correctly.")
        return
        
    try:
        result = load_all_valid_jobs()
    except Exception as e:
        print(f"Failed to load jobs: {e}")
        return
        
    print(f"Valid jobs loaded: {len(result.valid_jobs)}")
    print(f"Skipped records: {len(result.skipped_records)}")
    
    ai017_skipped = any(rec['job_id'] == 'AI017' for rec in result.skipped_records)
    
    if ai017_skipped:
        print("\nSuccess! Record 'AI017' was correctly skipped due to validation failure.")
        ai017_record = next(rec for rec in result.skipped_records if rec['job_id'] == 'AI017')
        print(f"AI017 Error Details:\n{ai017_record['error']}")
    else:
        print("\nFailed! Record 'AI017' should have been skipped but was not.")
        
    if result.valid_jobs:
        print("\n--- First Valid Record Description Text ---")
        print(result.valid_jobs[0].description_text)
    
if __name__ == "__main__":
    verify()
