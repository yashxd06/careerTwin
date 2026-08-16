import requests

url = "http://127.0.0.1:8000/api/v1/analyze-gap"
payload = {
  "candidate_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "target_job_id": "NET-F-008",
  "current_skills": [
    "Python",
    "JavaScript",
    "React",
    "SQL",
    "HTML",
    "CSS",
    "AWS"
  ],
  "academic_background": "B.Tech Computer Science and Engineering, Manipal Institute of Technology, CGPA 8.1"
}

response = requests.post(url, json=payload)
print(f"Status Code: {response.status_code}")
try:
    print(response.json())
except Exception as e:
    print("Response text:", response.text)
