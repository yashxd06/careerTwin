from fastapi.testclient import TestClient
from app.main import app
from app.modules.schemas import GapAnalysisResponse
import uuid

client = TestClient(app)

def run_tests():
    print("--- Test 1: Valid Request ---")
    valid_payload = {
        "candidate_id": str(uuid.uuid4()),
        "target_role": "Backend Engineer",
        "current_skills": ["Python", "SQL"],
        "academic_background": "B.Tech CSE, XYZ Institute of Technology"
    }
    
    response = client.post("/api/v1/analyze-gap", json=valid_payload)
    
    if response.status_code == 200:
        print("Success! Status code is 200.")
        # Assert schema validation succeeds
        try:
            GapAnalysisResponse.model_validate(response.json())
            print("Success! Mock response perfectly matches GapAnalysisResponse schema constraints.")
        except Exception as e:
            print(f"Validation failed: {e}")
            assert False, "Response schema validation failed"
    else:
        print(f"Failed! Expected 200, got {response.status_code}. Response: {response.text}")
        assert False, "Valid request test failed"

    print("\n--- Test 2: Invalid Request ---")
    invalid_payload = {
        "candidate_id": str(uuid.uuid4()),
        # missing target_role
        "current_skills": ["Python", "SQL"],
        "academic_background": "B.Tech CSE, XYZ Institute of Technology"
    }
    
    response = client.post("/api/v1/analyze-gap", json=invalid_payload)
    
    if response.status_code == 422:
        print("Success! Status code is 422 for malformed payload.")
        print(f"Validation Error Response: {response.json()}")
    else:
        print(f"Failed! Expected 422, got {response.status_code}. Response: {response.text}")
        assert False, "Invalid request test failed"

if __name__ == "__main__":
    run_tests()
