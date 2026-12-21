"""FastAPI router for repository analysis, job status, and graph retrieval."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.auth import get_optional_user
from app.cloner import InvalidRepoURLError
from app.jobs import JobManager
from app.models import AnalyzeRequest, AnalyzeResponse, GraphPayload, JobStatusResponse

router = APIRouter(prefix="/api", tags=["twintrace"])


def _get_jobs(request: Request) -> JobManager:
    return request.app.state.job_manager


@router.get("/health")
def health_check() -> dict[str, str]:
    """Liveness probe."""
    return {"status": "ok"}


@router.post("/analyze", response_model=AnalyzeResponse)
def analyze_repo(
    payload: AnalyzeRequest,
    request: Request,
    current_user: Optional[dict[str, Any]] = Depends(get_optional_user),
) -> AnalyzeResponse:
    """Validate a public GitHub URL and enqueue a background analysis job."""
    _ = current_user
    if not payload.url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A GitHub repository 'url' is required.",
        )

    jobs = _get_jobs(request)
    try:
        record = jobs.submit(payload.url)
    except InvalidRepoURLError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return AnalyzeResponse(
        job_id=record.job_id,
        repo_id=record.repo_id,
        status=record.status,
    )


@router.get("/jobs/{job_id}", response_model=JobStatusResponse)
def get_job_status(job_id: str, request: Request) -> JobStatusResponse:
    """Return current status, stage, and any error for `job_id`."""
    jobs = _get_jobs(request)
    record = jobs.get_job(job_id)
    if record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")
    return record.to_status_response()


@router.get("/graphs/{job_id}", response_model=GraphPayload)
def get_job_graph(job_id: str, request: Request) -> GraphPayload:
    """Return the completed `GraphPayload` for `job_id`."""
    jobs = _get_jobs(request)
    record = jobs.get_job(job_id)
    if record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")

    if record.status == "error":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=record.error or "Analysis job failed.",
        )
    if record.status != "done":
        raise HTTPException(
            status_code=status.HTTP_202_ACCEPTED,
            detail=f"Job is still {record.status}.",
        )

    graph = jobs.get_graph(job_id)
    if graph is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Graph is no longer cached; please re-analyze the repository.",
        )
    return graph
