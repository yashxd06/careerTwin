import os
import json
import asyncio
from typing import List
from google import genai
from pydantic import ValidationError
from fastapi import HTTPException

from app.modules.schemas import GapAnalysisResponse, JobDescriptionData

client = genai.Client()

async def generate_gap_analysis(job_data: JobDescriptionData, candidate_skills: List[str], academic_background: str) -> GapAnalysisResponse:
    prompt = f"""
    You are an expert technical recruiter and career coach.
    Analyze the gap between the candidate's profile and the target role.
    
    Target Role details:
    {job_data.description_text}
    
    Candidate's Academic Background: {academic_background}
    Candidate's Current Skills: {", ".join(candidate_skills)}
    
    Provide a detailed gap analysis, assessing core competencies and generating a learning roadmap.
    Ensure strict adherence to the provided response schema.
    """
    
    max_retries = 2
    for attempt in range(max_retries + 1):
        try:
            response = await client.aio.models.generate_content(
                model='gemini-3.6-flash',
                contents=prompt,
                config={'response_mime_type': 'application/json', 'response_schema': GapAnalysisResponse}
            )
            
            validated_response = response.parsed
            
            if not validated_response:
                raise ValueError("Received empty response from Gemini.")
            
            # Ensure target_role matches the dataset title
            validated_response.target_role = job_data.Title
            
            return validated_response
            
        except (ValueError, json.JSONDecodeError, ValidationError) as e:
            print("--- LLM Validation Error ---")
            raw_text = response.text if 'response' in locals() and hasattr(response, 'text') else 'No response'
            print(f"Raw response text: {raw_text}")
            print(f"Error details: {e}")
            print("----------------------------")
            if attempt == max_retries:
                print(f"Final attempt failed: {e}")
                raise HTTPException(status_code=500, detail="Failed to parse or validate LLM response after retries.")
            print(f"Attempt {attempt + 1} failed parsing/validating, retrying...")
            await asyncio.sleep(1) # wait before retry
        except Exception as e:
            # Network/Timeout or API errors
            if attempt == max_retries:
                print(f"Final API call attempt failed: {e}")
                raise HTTPException(status_code=500, detail=f"LLM API request failed: {str(e)}")
            print(f"Attempt {attempt + 1} API call failed, retrying...")
            await asyncio.sleep(2)
