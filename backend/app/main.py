from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db, get_engine
from app.routers import runs, suites
from app.schemas import HealthResponse
from app.seed import init_db_and_seed


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Ensure tables exist and idempotently seed demo suites on startup."""
    await init_db_and_seed()
    yield
    await get_engine().dispose()


app = FastAPI(
    title="EvalBench API",
    description="LLM Prompt Regression & Eval Harness",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(suites.router)
app.include_router(runs.router)


@app.get("/health", response_model=HealthResponse, tags=["health"])
async def health_check(db: AsyncSession = Depends(get_db)) -> HealthResponse:
    """Verify API and Neon PostgreSQL connectivity (used for cold-start detection)."""
    try:
        await db.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Database connection failed: {exc}",
        ) from exc
    return HealthResponse(status="ok", db="connected")
