"""In-memory background job manager backed by a single-worker ThreadPoolExecutor."""

from __future__ import annotations

import threading
import time
import uuid
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Optional

from app import cloner
from app.graph_builder import index_repository
from app.models import GraphPayload, JobStatus, JobStatusResponse

DEFAULT_MAX_CACHED_GRAPHS = 8


@dataclass
class JobRecord:
    """Internal state for a repository analysis job."""

    job_id: str
    repo_id: str
    repo_url: str
    status: JobStatus = "queued"
    stage: str = "Queued"
    message: str = "Queued"
    error: Optional[str] = None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    graph: Optional[GraphPayload] = None

    def to_status_response(self) -> JobStatusResponse:
        progress_map: dict[JobStatus, float] = {
            "queued": 0.0,
            "cloning": 0.25,
            "indexing": 0.65,
            "done": 1.0,
            "error": 1.0,
        }
        return JobStatusResponse(
            job_id=self.job_id,
            repo_id=self.repo_id,
            repo_url=self.repo_url,
            status=self.status,
            stage=self.stage,
            message=self.message,
            progress=progress_map[self.status],
            error=self.error,
            created_at=self.created_at,
            updated_at=self.updated_at,
        )


class JobManager:
    """Thread-safe in-memory job queue with LRU graph cache."""

    def __init__(self, max_cached_graphs: int = DEFAULT_MAX_CACHED_GRAPHS) -> None:
        self._max_cached = max(1, max_cached_graphs)
        self._lock = threading.Lock()
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="twintrace-worker")
        self._jobs: dict[str, JobRecord] = {}
        self._url_to_job_id: dict[str, str] = {}
        self._cached_graphs: OrderedDict[str, GraphPayload] = OrderedDict()

    def submit(self, raw_url: str) -> JobRecord:
        """Validate `raw_url` and enqueue an analysis job (or return an active/cached one)."""
        canonical_url, owner, repo = cloner.validate_github_url(raw_url)
        repo_id = f"{owner}/{repo}"

        with self._lock:
            existing_id = self._url_to_job_id.get(canonical_url)
            if existing_id and existing_id in self._jobs:
                existing = self._jobs[existing_id]
                if existing.status in ("queued", "cloning", "indexing"):
                    return existing
                if existing.status == "done" and existing_id in self._cached_graphs:
                    self._cached_graphs.move_to_end(existing_id)
                    return existing

            job_id = uuid.uuid4().hex[:12]
            record = JobRecord(
                job_id=job_id,
                repo_id=repo_id,
                repo_url=canonical_url,
                status="queued",
                stage="Queued",
                message="Queued",
            )
            self._jobs[job_id] = record
            self._url_to_job_id[canonical_url] = job_id

        self._executor.submit(self._run_job, job_id, canonical_url)
        return record

    def get_job(self, job_id: str) -> Optional[JobRecord]:
        with self._lock:
            return self._jobs.get(job_id)

    def get_graph(self, job_id: str) -> Optional[GraphPayload]:
        with self._lock:
            if job_id in self._cached_graphs:
                self._cached_graphs.move_to_end(job_id)
                return self._cached_graphs[job_id]
            rec = self._jobs.get(job_id)
            return rec.graph if rec else None

    def _update(
        self,
        job_id: str,
        *,
        status: Optional[JobStatus] = None,
        stage: Optional[str] = None,
        message: Optional[str] = None,
        error: Optional[str] = None,
        graph: Optional[GraphPayload] = None,
    ) -> None:
        with self._lock:
            rec = self._jobs.get(job_id)
            if not rec:
                return
            if status is not None:
                rec.status = status
            if stage is not None:
                rec.stage = stage
            if message is not None:
                rec.message = message
            elif stage is not None:
                rec.message = stage
            if error is not None:
                rec.error = error
            if graph is not None:
                rec.graph = graph
                self._cached_graphs[job_id] = graph
                self._cached_graphs.move_to_end(job_id)
                while len(self._cached_graphs) > self._max_cached:
                    evicted_id, _ = self._cached_graphs.popitem(last=False)
                    evicted_rec = self._jobs.get(evicted_id)
                    if evicted_rec is not None:
                        evicted_rec.graph = None
            rec.updated_at = datetime.now(timezone.utc)

    def _run_job(self, job_id: str, canonical_url: str) -> None:
        t_total_start = time.perf_counter()
        timings: dict[str, float] = {}
        try:
            self._update(
                job_id,
                status="cloning",
                stage="Fetching source archive...",
                message="Fetching source archive...",
            )
            t_fetch_start = time.perf_counter()
            with cloner.cloned_github_repo(canonical_url) as clone_info:
                t_fetch = time.perf_counter() - t_fetch_start
                self._update(
                    job_id,
                    status="indexing",
                    stage="Parsing files...",
                    message="Parsing files...",
                )
                graph = index_repository(
                    clone_info.repo_dir,
                    repo_name=clone_info.repo,
                    source="github",
                    url=clone_info.canonical_url,
                    commit_sha=clone_info.commit_sha,
                    progress_callback=lambda msg: self._update(
                        job_id, status="indexing", stage=msg, message=msg
                    ),
                    timings_out=timings,
                    extra_truncated=clone_info.truncated,
                    preloaded_files=clone_info.preloaded_files or None,
                )
            payload_bytes = len(graph.model_dump_json().encode("utf-8"))
            payload_mb = payload_bytes / (1024 * 1024)
            t_total = time.perf_counter() - t_total_start
            print(
                f"[timing] fetch={t_fetch:.2f}s | discover={timings.get('discover', 0.0):.2f}s "
                f"({int(timings.get('files', graph.repo.stats.files))} files) | "
                f"extract={timings.get('extract', 0.0):.2f}s | "
                f"resolve={timings.get('resolve', 0.0):.2f}s | "
                f"clones={timings.get('clones', 0.0):.2f}s | "
                f"build={timings.get('build', 0.0):.2f}s | "
                f"payload_mb={payload_mb:.2f} | total={t_total:.2f}s",
                flush=True,
            )
            self._update(
                job_id,
                status="done",
                stage="Complete",
                message="Complete",
                graph=graph,
            )
        except Exception as exc:
            self._update(
                job_id,
                status="error",
                stage="Failed",
                message=str(exc),
                error=str(exc),
            )

    def shutdown(self) -> None:
        self._executor.shutdown(wait=False)
