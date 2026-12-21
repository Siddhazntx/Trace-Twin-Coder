"""Pydantic schemas for the Trace-Twin-Coder repository graph and API."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated, Literal, Optional, Union

from pydantic import BaseModel, Field, field_validator, model_validator

MAX_NODE_CODE_LINES = 200


def _cap_code_lines(code: Optional[str], max_lines: int = MAX_NODE_CODE_LINES) -> Optional[str]:
    """Cap source code snippets to at most `max_lines` lines."""
    if code is None:
        return None
    lines = code.splitlines()
    if len(lines) <= max_lines:
        return code
    return "\n".join(lines[:max_lines])


class SkippedFile(BaseModel):
    """Details for a repository file skipped during indexing."""

    path: str
    reason: str


class RepoStats(BaseModel):
    """Summary counts and timing for an indexed repository."""

    files: int = Field(default=0, ge=0)
    functions: int = Field(default=0, ge=0)
    call_edges: int = Field(default=0, ge=0)
    unresolved: int = Field(default=0, ge=0)
    similar_pairs: int = Field(default=0, ge=0)
    index_seconds: float = Field(default=0.0, ge=0.0)
    skipped_files: int = Field(default=0, ge=0)
    skipped_reasons: dict[str, int] = Field(default_factory=dict)
    skipped_details: list[SkippedFile] = Field(default_factory=list)
    clone_truncated: bool = False
    warnings: list[str] = Field(default_factory=list)


class RepoMetadata(BaseModel):
    """Top-level metadata for an analyzed repository."""

    name: str
    source: Literal["github", "local", "demo"]
    url: Optional[str] = None
    commit_sha: Optional[str] = None
    indexed_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    stats: RepoStats = Field(default_factory=RepoStats)


NodeType = Literal["folder", "file", "class", "function", "method", "external"]


class GraphNode(BaseModel):
    """A node in the repository call/similarity/hierarchy graph.

    ID conventions:
    - folder: ``dir:<path>`` or ``dir:.`` for repo root
    - file: repo-relative POSIX path (e.g. ``pkg/mod.py``)
    - class: ``<file>::<Class>``
    - function / method: ``<file>::<qualified.name>`` (nested: ``outer.inner``;
      collision suffix: ``#2``, ``#3``, ...)
    - external: ``ext::<dotted.name>``
    """

    id: str
    type: NodeType
    name: str
    parent: Optional[str] = None
    path: Optional[str] = None
    start_line: Optional[int] = Field(default=None, ge=1)
    end_line: Optional[int] = Field(default=None, ge=1)
    loc: Optional[int] = Field(default=None, ge=0)
    signature: Optional[str] = None
    docstring: Optional[str] = None
    code: Optional[str] = None
    is_test: bool = False

    @field_validator("code")
    @classmethod
    def _validate_code_line_cap(cls, value: Optional[str]) -> Optional[str]:
        return _cap_code_lines(value)


class ImportsEdge(BaseModel):
    """Directed import relationship between modules or external symbols."""

    src: str
    dst: str
    type: Literal["imports"] = "imports"
    line: Optional[int] = Field(default=None, ge=1)


CallConfidence = Literal["certain", "likely", "possible"]


class CallsEdge(BaseModel):
    """Directed call relationship between functions/methods or external targets."""

    src: str
    dst: str
    type: Literal["calls"] = "calls"
    confidence: CallConfidence
    line: int = Field(ge=1)


CloneType = Literal["exact", "near"]


class SimilarEdge(BaseModel):
    """Undirected-style similarity link between two function/method nodes."""

    src: str
    dst: str
    type: Literal["similar"] = "similar"
    similarity: float = Field(ge=0.0, le=1.0)
    clone_type: CloneType


GraphEdge = Annotated[
    Union[ImportsEdge, CallsEdge, SimilarEdge],
    Field(discriminator="type"),
]


UnresolvedReason = Literal["dynamic_call", "ambiguous_attribute", "unknown_receiver"]


class UnresolvedCall(BaseModel):
    """A call site that could not be statically resolved to a target node."""

    function_id: str
    expr: str
    line: int = Field(ge=1)
    reason: UnresolvedReason


class AggregateEdge(BaseModel):
    """Rolled-up edge count between two folders or two files."""

    src: str
    dst: str
    count: int = Field(ge=1)


class GraphAggregates(BaseModel):
    """Precomputed folder-level and file-level edge rollups."""

    folder_edges: list[AggregateEdge] = Field(default_factory=list)
    file_edges: list[AggregateEdge] = Field(default_factory=list)


class RepoGraph(BaseModel):
    """Complete JSON graph schema returned for an analyzed repository."""

    repo: RepoMetadata
    nodes: list[GraphNode] = Field(default_factory=list)
    edges: list[GraphEdge] = Field(default_factory=list)
    unresolved: list[UnresolvedCall] = Field(default_factory=list)
    aggregates: GraphAggregates = Field(default_factory=GraphAggregates)


# ---------------------------------------------------------------------------
# API Request / Response Models
# ---------------------------------------------------------------------------


class AnalyzeRequest(BaseModel):
    """Request payload for ``POST /api/analyze``."""

    url: Optional[str] = None
    local_path: Optional[str] = None

    @model_validator(mode="after")
    def _validate_target(self) -> AnalyzeRequest:
        has_url = bool(self.url and self.url.strip())
        has_local = bool(self.local_path and self.local_path.strip())
        if has_url == has_local:
            raise ValueError("Provide exactly one of 'url' or 'local_path'.")
        return self


JobStatus = Literal["queued", "cloning", "indexing", "done", "error"]


class AnalyzeResponse(BaseModel):
    """Response payload for ``POST /api/analyze``."""

    job_id: str
    status: JobStatus
    repo_id: Optional[str] = None


class JobStatusResponse(BaseModel):
    """Response payload for ``GET /api/jobs/{job_id}``."""

    job_id: str
    status: JobStatus
    repo_id: Optional[str] = None
    repo_url: Optional[str] = None
    stage: Optional[str] = None
    message: Optional[str] = None
    progress: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    error: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class RepoGraphResponse(RepoGraph):
    """Response payload for ``GET /api/repos/{repo_id}/graph``."""


GraphPayload = RepoGraph
