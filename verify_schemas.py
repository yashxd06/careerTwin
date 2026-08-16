import json
import copy
from pydantic import ValidationError
from app.modules.schemas import GapAnalysisResponse

sample_json = {
  "target_role": "AI Engineer",
  "readiness_band": "Developing",
  "analysis_confidence": "High",
  "core_competencies": [
    {
      "competency_name": "System Design",
      "required_level": "Intermediate",
      "candidate_level": "Beginner",
      "status": "Gap",
      "missing_keywords": ["Microservices", "Load Balancing"]
    }
  ],
  "learning_roadmap": [
    {
      "priority": "High",
      "topic": "Docker & Containerization",
      "estimated_weeks": 2,
      "justification": "Appears in 85% of standard job descriptions for this role."
    }
  ]
}

def run_tests():
    print("--- Test 1: Valid Sample JSON ---")
    try:
        response = GapAnalysisResponse(**sample_json)
        print("Success! Model validated perfectly.")
        print(response.model_dump_json(indent=2))
    except ValidationError as e:
        print("Test 1 Failed!")
        print(e)
        
    print("\n--- Test 2: Invalid Categorical Status ---")
    invalid_json = copy.deepcopy(sample_json)
    invalid_json["core_competencies"][0]["status"] = "Not a valid status"
    try:
        response = GapAnalysisResponse(**invalid_json)
        print("Test 2 Failed! Model incorrectly validated an invalid enum status.")
    except ValidationError as e:
        print("Success! Caught validation error for invalid status as expected.")
        print(e)
        
    print("\n--- Test 3: Invalid Readiness Band ---")
    invalid_json2 = copy.deepcopy(sample_json)
    invalid_json2["readiness_band"] = "ReadyToHire"
    try:
        response = GapAnalysisResponse(**invalid_json2)
        print("Test 3 Failed! Model incorrectly validated an invalid readiness band.")
    except ValidationError as e:
        print("Success! Caught validation error for invalid readiness band as expected.")
        print(e)

if __name__ == "__main__":
    run_tests()
