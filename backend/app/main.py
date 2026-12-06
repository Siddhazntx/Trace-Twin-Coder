"""FastAPI application entrypoint with CORS and background job manager."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import router as api_router
from app.jobs import JobManager


def _get_cors_origins() -> list[str]:
    origins = ["http://localhost:5173"]
    extra = os.environ.get("CORS_ORIGINS", "")
    for item in extra.split(","):
        cleaned = item.strip()
        if cleaned and cleaned not in origins:
            origins.append(cleaned)
    return origins


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""

    @asynccontextmanager
    async def lifespan(app_instance: FastAPI):
        manager = JobManager()
        app_instance.state.job_manager = manager
        try:
            yield
        finally:
            manager.shutdown()

    application = FastAPI(
        title="Trace-Twin-Coder API",
        version="0.1.0",
        lifespan=lifespan,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=_get_cors_origins(),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    application.include_router(api_router)
    return application


app = create_app()
