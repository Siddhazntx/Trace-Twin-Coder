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
from app.auth import get_optional_user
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
        assert job_status.get("message") == "Complete"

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


def test_safe_rmtree_readonly_longpath_and_missing(tmp_path: Path) -> None:
    import os
    import stat

    target = tmp_path / "cleanup_target"
    nested = target
    # Build >270 char nested path on Windows to exercise extended-length cleanup
    for i in range(10):
        nested = nested / f"segment_{i:02d}_abcdefghijklmnop"
    long_nested = cloner._win_long_path(nested)
    os.makedirs(long_nested, exist_ok=True)

    ro_file = os.path.join(long_nested, "pack.idx")
    with open(ro_file, "w", encoding="utf-8") as fh:
        fh.write("readonly")
    os.chmod(ro_file, stat.S_IREAD)

    assert os.path.exists(long_nested)
    cloner.safe_rmtree(target)
    assert not target.exists()

    # Calling safe_rmtree on an already-deleted path must never raise
    cloner.safe_rmtree(target)


def test_tarball_filtered_extraction_prioritizes_src_and_caps(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import io
    import tarfile
    import urllib.request

    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tf:
        entries = {
            "repo-deadbeef/src/a.py": b"def a(): return 1\n",
            "repo-deadbeef/src/b.py": b"def b(): return 2\n",
            "repo-deadbeef/src/vendor.min.js": b"var x=1;\n",
            "repo-deadbeef/.github/workflows/ci.yml": b"name: ci\n",
            "repo-deadbeef/fixtures/sample.py": b"def fx(): return 9\n",
            "repo-deadbeef/tests/test_a.py": b"def test_a(): pass\n",
            "repo-deadbeef/src/c.py": b"def c(): return 3\n",
        }
        for name, data in entries.items():
            info = tarfile.TarInfo(name=name)
            info.size = len(data)
            tf.addfile(info, io.BytesIO(data))

    buf.seek(0)

    class _DummyResp(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *args):
            self.close()

    monkeypatch.setattr(urllib.request, "urlopen", lambda *a, **kw: _DummyResp(buf.getvalue()))

    out_dir = tmp_path / "extracted"
    count, truncated = cloner._download_and_extract_tarball(
        "demo", "repo", "deadbeef", out_dir, max_indexed_files=3
    )
    assert count == 3
    assert truncated is True
    assert (out_dir / "src" / "a.py").is_file()
    assert (out_dir / "src" / "b.py").is_file()
    assert (out_dir / "src" / "c.py").is_file()
    assert not (out_dir / "tests" / "test_a.py").exists()
    assert not (out_dir / "fixtures" / "sample.py").exists()
    assert not (out_dir / "src" / "vendor.min.js").exists()
    assert not (out_dir / ".github").exists()


def test_tarball_extraction_rejects_traversal_and_symlinks(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import io
    import tarfile
    import urllib.request

    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tf:
        safe_file = tarfile.TarInfo(name="repo-deadbeef/src/safe.py")
        safe_data = b"def safe(): return True\n"
        safe_file.size = len(safe_data)
        tf.addfile(safe_file, io.BytesIO(safe_data))

        for name in (
            "repo-deadbeef/../escaped.py",
            "repo-deadbeef/src/../../escaped.py",
        ):
            traversal = tarfile.TarInfo(name=name)
            traversal_data = b"def escaped(): return True\n"
            traversal.size = len(traversal_data)
            tf.addfile(traversal, io.BytesIO(traversal_data))

        symlink = tarfile.TarInfo(name="repo-deadbeef/src/link.py")
        symlink.type = tarfile.SYMTYPE
        symlink.linkname = "../../outside.py"
        tf.addfile(symlink)

    buf.seek(0)

    class _DummyResp(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *args):
            self.close()

    monkeypatch.setattr(urllib.request, "urlopen", lambda *a, **kw: _DummyResp(buf.getvalue()))

    out_dir = tmp_path / "extracted"
    count, truncated = cloner._download_and_extract_tarball(
        "demo", "repo", "deadbeef", out_dir
    )

    assert count == 1
    assert truncated is False
    assert (out_dir / "src" / "safe.py").is_file()
    assert not (out_dir / "escaped.py").exists()
    assert not (out_dir / "src" / "link.py").exists()
    assert not (tmp_path / "outside.py").exists()


def _make_hs256_jwt(payload: dict[str, object], secret: str, alg: str = "HS256") -> str:
    import base64
    import hashlib
    import hmac
    import json

    def _b64(data: dict[str, object]) -> str:
        raw = json.dumps(data, separators=(",", ":")).encode("utf-8")
        return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")

    header_b64 = _b64({"alg": alg, "typ": "JWT"})
    payload_b64 = _b64(payload)
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).rstrip(b"=").decode("ascii")
    return f"{header_b64}.{payload_b64}.{sig_b64}"


def test_get_optional_user_handles_missing_valid_and_invalid_tokens(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    secret = "super-secret-supabase-jwt-key-for-testing"
    valid_token = _make_hs256_jwt(
        {"sub": "user-123", "email": "dev@example.com", "role": "authenticated", "exp": time.time() + 300},
        secret,
    )

    monkeypatch.delenv("SUPABASE_JWT_SECRET", raising=False)
    assert get_optional_user(f"Bearer {valid_token}") is None

    monkeypatch.setenv("SUPABASE_JWT_SECRET", secret)
    assert get_optional_user(None) is None
    assert get_optional_user("Basic abc123") is None
    assert get_optional_user("Bearer not.a.valid.jwt") is None
    assert get_optional_user(f"Bearer {_make_hs256_jwt({'sub': 'u1'}, 'wrong-secret')}") is None
    assert get_optional_user(f"Bearer {_make_hs256_jwt({'sub': 'u1', 'exp': time.time() - 60}, secret)}") is None
    assert get_optional_user(f"Bearer {_make_hs256_jwt({'sub': 'u1'}, secret, alg='none')}") is None

    parsed = get_optional_user(f"Bearer {valid_token}")
    assert parsed is not None
    assert parsed["sub"] == "user-123"
    assert parsed["email"] == "dev@example.com"


def test_cors_allows_authorization_header_on_analyze_preflight(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SUPABASE_JWT_SECRET", "test-secret")
    with TestClient(create_app()) as client:
        preflight = client.options(
            "/api/analyze",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "authorization, content-type",
            },
        )
        assert preflight.status_code == 200
        allowed = preflight.headers.get("access-control-allow-headers", "").lower()
        assert "authorization" in allowed


def test_analyze_accepts_bearer_token_without_breaking_public_flow(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    secret = "test-jwt-secret"
    monkeypatch.setenv("SUPABASE_JWT_SECRET", secret)

    @contextmanager
    def fake_cloned_github_repo(raw_url: str):
        canonical, owner, repo = cloner.validate_github_url(raw_url)
        yield CloneInfo(
            repo_dir=SAMPLE_SHOP,
            canonical_url=canonical,
            owner=owner,
            repo=repo,
            commit_sha="cafebabe1234",
        )

    monkeypatch.setattr(cloner, "cloned_github_repo", fake_cloned_github_repo)
    token = _make_hs256_jwt(
        {"sub": "auth-user-99", "email": "alice@example.com", "exp": time.time() + 300},
        secret,
    )

    with TestClient(create_app()) as client:
        resp_valid = client.post(
            "/api/analyze",
            json={"url": "https://github.com/demo/auth_repo"},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp_valid.status_code == 200
        assert resp_valid.json()["repo_id"] == "demo/auth_repo"

        resp_bad = client.post(
            "/api/analyze",
            json={"url": "https://github.com/demo/guest_repo"},
            headers={"Authorization": "Bearer tampered.token.value"},
        )
        assert resp_bad.status_code == 200
        assert resp_bad.json()["repo_id"] == "demo/guest_repo"
