"""Tests for FastAPI endpoints, URL validation, and background job flow."""

from __future__ import annotations

import sys
import time
from contextlib import contextmanager
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import cloner
from app.cloner import CloneInfo
from app.main import create_app
from app.models import GraphPayload

SAMPLE_SHOP = Path(__file__).resolve().parent / "fixtures" / "sample_shop"


def test_health_endpoint() -> None:
    with TestClient(create_app()) as client:
        resp = client.get("/api/health")
        assert resp.status_code == 200
        assert resp.json() == {"status": "ok"}


@pytest.mark.parametrize(
    "bad_url",
    [
        "https://gitlab.com/owner/repo",
        "http://github.com/owner/repo",
        "git@github.com:owner/repo.git",
        "ssh://git@github.com/owner/repo",
        "/tmp/local_repo",
        "C:\\Users\\demo\\repo",
        "https://github.com/owner/repo;rm -rf /",
        "https://github.com/owner/repo$(whoami)",
        "https://github.com/owner/repo/tree/main",
        "https://github.com/owner/..",
    ],
)
def test_analyze_rejects_invalid_github_urls(bad_url: str) -> None:
    with TestClient(create_app()) as client:
        resp = client.post("/api/analyze", json={"url": bad_url})
        assert resp.status_code == 400


def test_unknown_job_and_graph_return_404() -> None:
    with TestClient(create_app()) as client:
        assert client.get("/api/jobs/nonexistent").status_code == 404
        assert client.get("/api/graphs/nonexistent").status_code == 404


def test_end_to_end_analyze_job_and_graph(monkeypatch: pytest.MonkeyPatch) -> None:
    @contextmanager
    def fake_cloned_github_repo(raw_url: str):
        canonical, owner, repo = cloner.validate_github_url(raw_url)
        yield CloneInfo(
            repo_dir=SAMPLE_SHOP,
            canonical_url=canonical,
            owner=owner,
            repo=repo,
            commit_sha="deadbeef1234567890",
        )

    monkeypatch.setattr(cloner, "cloned_github_repo", fake_cloned_github_repo)

    with TestClient(create_app()) as client:
        post_resp = client.post(
            "/api/analyze",
            json={"url": "https://github.com/demo/sample_shop.git/"},
        )
        assert post_resp.status_code == 200
        body = post_resp.json()
        job_id = body["job_id"]
        assert body["repo_id"] == "demo/sample_shop"
        assert body["status"] in ("queued", "cloning", "indexing", "done")

        # Poll until done
        deadline = time.monotonic() + 5.0
        job_status = None
        while time.monotonic() < deadline:
            job_resp = client.get(f"/api/jobs/{job_id}")
            assert job_resp.status_code == 200
            job_status = job_resp.json()
            if job_status["status"] in ("done", "error"):
                break
            time.sleep(0.05)

        assert job_status is not None
        assert job_status["status"] == "done", job_status.get("error")

        graph_resp = client.get(f"/api/graphs/{job_id}")
        assert graph_resp.status_code == 200
        payload = GraphPayload.model_validate(graph_resp.json())
        assert payload.repo.source == "github"
        assert payload.repo.url == "https://github.com/demo/sample_shop"
        assert payload.repo.commit_sha == "deadbeef1234567890"
        assert payload.repo.stats.files == 8

        # Submitting same normalized URL returns cached/deduplicated job_id
        dup_resp = client.post(
            "/api/analyze",
            json={"url": "https://github.com/demo/sample_shop"},
        )
        assert dup_resp.status_code == 200
        assert dup_resp.json()["job_id"] == job_id
