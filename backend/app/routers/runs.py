from fastapi import APIRouter

# Phase 2 will implement POST /api/runs/stream, GET /api/runs/{run_id}, and GET /api/runs/compare.
router = APIRouter(prefix="/api/runs", tags=["runs"])
