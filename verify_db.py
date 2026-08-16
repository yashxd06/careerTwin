from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from app.modules.models import Base, CandidateProfile, GapAnalysisLog

# Create an in-memory SQLite database
engine = create_engine("sqlite:///:memory:", echo=False)

# Create all tables
Base.metadata.create_all(engine)

# Use a session to interact with the database
with Session(engine) as session:
    # 1. Create a mock candidate
    candidate = CandidateProfile(
        degree="B.Tech Computer Science",
        cgpa=8.5,
        github_repos=12,
        skills=["Python", "SQLAlchemy", "FastAPI"],
        target_roles=["Backend Developer", "Data Engineer"]
    )
    
    # 2. Create a mock gap analysis log attached to the candidate
    gap_analysis = GapAnalysisLog(
        target_role="Backend Developer",
        readiness_band="High",
        analysis_confidence="High",
        analysis_data={
            "core_competencies": ["Python", "Databases"],
            "learning_roadmap": ["Advanced System Design", "Kubernetes"]
        }
    )
    
    candidate.gap_analysis_logs.append(gap_analysis)
    
    # 3. Add to session and commit
    session.add(candidate)
    session.commit()
    
    print(f"Created Candidate: {candidate.id} - {candidate.degree}")
    print(f"Created Gap Analysis Log: {gap_analysis.id} for Role: {gap_analysis.target_role}")
    
    # 4. Query it back
    print("\n--- Querying Data Back ---")
    queried_candidate = session.query(CandidateProfile).first()
    print(f"Queried Candidate: ID: {queried_candidate.id}, Degree: {queried_candidate.degree}, CGPA: {queried_candidate.cgpa}")
    print(f"Skills: {queried_candidate.skills}")
    
    for log in queried_candidate.gap_analysis_logs:
        print(f"  Associated Log: ID: {log.id}, Role: {log.target_role}, Readiness: {log.readiness_band}")
        print(f"  Analysis Data: {log.analysis_data}")

print("\nDatabase verification completed successfully.")
