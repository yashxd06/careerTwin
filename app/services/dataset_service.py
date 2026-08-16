import json
from typing import List, Dict, NamedTuple
from pydantic import ValidationError
from app.modules.schemas import JobDescriptionData

class IngestionResult(NamedTuple):
    valid_jobs: List[JobDescriptionData]
    skipped_records: List[Dict[str, str]]

class JobNotFoundError(Exception):
    pass

def load_all_valid_jobs(file_path: str = "data/jobs.json") -> IngestionResult:
    valid_jobs = []
    skipped_records = []
    
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            data = json.load(f)
    except FileNotFoundError:
        raise FileNotFoundError(f"Dataset not found at {file_path}")
    except json.JSONDecodeError as e:
        raise ValueError(f"Failed to parse JSON dataset at {file_path}: {e}")
        
    for item in data:
        try:
            job_data = JobDescriptionData.model_validate(item)
            valid_jobs.append(job_data)
        except ValidationError as e:
            job_id = str(item.get("JobID", "unknown"))
            print(f"Warning: Skipping invalid job record {job_id}: {e}")
            skipped_records.append({"job_id": job_id, "error": str(e)})
            
    return IngestionResult(valid_jobs=valid_jobs, skipped_records=skipped_records)

def find_job_by_id(job_id: str, dataset: List[JobDescriptionData]) -> JobDescriptionData:
    for job in dataset:
        if job.JobID == job_id:
            return job
    raise JobNotFoundError(f"Job with ID {job_id} not found in dataset")
