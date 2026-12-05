import asyncio
from collections.abc import AsyncGenerator
import json
from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db, get_session_factory
from app.evaluator import (
    MAX_CONCURRENT_CASES,
    CaseEvaluationOutcome,
    create_gemini_client,
    evaluate_single_case,
)
from app.models import EvalResult, EvalRun, Suite, TestCase
from app.rate_limit import enforce_run_rate_limit
from app.schemas import (
    CompareCaseDiff,
    CompareCaseSnapshot,
    CompareSummaryCounts,
    DiffStatus,
    EvalResultDetail,
    EvalRunDetail,
    EvalRunStreamRequest,
    EvalRunSummary,
    RunComparisonResponse,
)

router = APIRouter(prefix="/api/runs", tags=["runs"])


def _format_sse(event_name: str, payload: dict[str, Any]) -> str:
    """Format a Server-Sent Events frame."""
    return f"event: {event_name}\ndata: {json.dumps(payload)}\n\n"


@router.post("/stream")
async def stream_eval_run(
    payload: EvalRunStreamRequest,
    request: Request,
    x_gemini_api_key: Optional[str] = Header(default=None, alias="X-Gemini-Api-Key"),
    db: AsyncSession = Depends(get_db),
) -> StreamingResponse:
    """
    Launch an asynchronous evaluation run across all test cases in a suite and
    stream run_started, case_result, and run_completed SSE events as results finish.
    """
    api_key = await enforce_run_rate_limit(request, x_gemini_api_key)

    suite = await db.scalar(select(Suite).where(Suite.id == payload.suite_id))
    if suite is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Suite {payload.suite_id} not found.",
        )

    cases_result = await db.execute(
        select(TestCase)
        .where(TestCase.suite_id == payload.suite_id)
        .order_by(TestCase.created_at.asc())
    )
    test_cases = list(cases_result.scalars().all())
    if not test_cases:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Suite has no test cases to evaluate.",
        )

    effective_model = (payload.model_name or "").strip() or settings.GEMINI_MODEL

    # Snapshot plain values so async tasks never share SQLAlchemy ORM state across coroutines.
    case_snapshots = [
        {
            "id": tc.id,
            "name": tc.name,
            "input_text": tc.input_text,
            "assertions_json": dict(tc.assertions_json or {}),
            "rubric": tc.rubric,
        }
        for tc in test_cases
    ]

    eval_run = EvalRun(
        suite_id=payload.suite_id,
        label=payload.label,
        prompt_text=payload.prompt_text,
        model_name=effective_model,
        pass_rate=0.0,
        avg_latency_ms=0,
        total_cases=len(case_snapshots),
        passed_cases=0,
        status="running",
    )
    db.add(eval_run)
    await db.commit()
    await db.refresh(eval_run)

    run_id = eval_run.id
    total_cases = len(case_snapshots)
    prompt_text = payload.prompt_text

    async def event_stream() -> AsyncGenerator[str, None]:
        yield _format_sse(
            "run_started",
            {"run_id": str(run_id), "total_cases": total_cases},
        )

        semaphore = asyncio.Semaphore(MAX_CONCURRENT_CASES)
        client = create_gemini_client(api_key)
        tasks = [
            asyncio.create_task(
                evaluate_single_case(
                    semaphore=semaphore,
                    client=client,
                    api_key=api_key,
                    model_name=effective_model,
                    prompt_text=prompt_text,
                    case_id=snap["id"],
                    case_name=snap["name"],
                    input_text=snap["input_text"],
                    assertions_json=snap["assertions_json"],
                    rubric=snap["rubric"],
                )
            )
            for snap in case_snapshots
        ]

        passed_cases = 0
        total_latency_ms = 0
        completed_successfully = False
        session_factory = get_session_factory()

        try:
            async with session_factory() as stream_db:
                for completed_task in asyncio.as_completed(tasks):
                    outcome: CaseEvaluationOutcome = await completed_task

                    if outcome.passed:
                        passed_cases += 1
                    total_latency_ms += outcome.latency_ms

                    result_row = EvalResult(
                        run_id=run_id,
                        case_id=outcome.case_id,
                        output_text=outcome.output_text,
                        deterministic_passed=outcome.deterministic_passed,
                        assertion_errors=outcome.assertion_errors,
                        judge_score=outcome.judge_score,
                        judge_reason=outcome.judge_reason,
                        passed=outcome.passed,
                        latency_ms=outcome.latency_ms,
                    )
                    stream_db.add(result_row)
                    await stream_db.commit()

                    yield _format_sse(
                        "case_result",
                        {
                            "case_id": str(outcome.case_id),
                            "case_name": outcome.case_name,
                            "passed": outcome.passed,
                            "deterministic_passed": outcome.deterministic_passed,
                            "assertion_errors": outcome.assertion_errors,
                            "judge_score": outcome.judge_score,
                            "judge_reason": outcome.judge_reason,
                            "latency_ms": outcome.latency_ms,
                            "output_text": outcome.output_text,
                        },
                    )

                pass_rate = round((passed_cases / total_cases) * 100, 2) if total_cases else 0.0
                avg_latency_ms = round(total_latency_ms / total_cases) if total_cases else 0

                db_run = await stream_db.get(EvalRun, run_id)
                if db_run is not None:
                    db_run.passed_cases = passed_cases
                    db_run.pass_rate = pass_rate
                    db_run.avg_latency_ms = avg_latency_ms
                    db_run.status = "completed"
                    await stream_db.commit()

                completed_successfully = True
                yield _format_sse(
                    "run_completed",
                    {
                        "run_id": str(run_id),
                        "passed_cases": passed_cases,
                        "total_cases": total_cases,
                        "pass_rate": pass_rate,
                        "avg_latency_ms": avg_latency_ms,
                    },
                )
        finally:
            if not completed_successfully:
                for task in tasks:
                    if not task.done():
                        task.cancel()
                await asyncio.gather(*tasks, return_exceptions=True)
                async with session_factory() as cleanup_db:
                    db_run = await cleanup_db.get(EvalRun, run_id)
                    if db_run is not None and db_run.status == "running":
                        db_run.status = "cancelled"
                        await cleanup_db.commit()

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


def _classify_diff(
    baseline_passed: Optional[bool],
    candidate_passed: Optional[bool],
) -> DiffStatus:
    """Classify a test case diff between baseline and candidate runs."""
    base_ok = bool(baseline_passed)
    cand_ok = bool(candidate_passed)
    if not base_ok and cand_ok and baseline_passed is not None:
        return "FIXED"
    if base_ok and not cand_ok:
        return "REGRESSION"
    if cand_ok:
        return "PASS"
    return "FAIL"


def _to_snapshot(result: EvalResult) -> CompareCaseSnapshot:
    return CompareCaseSnapshot(
        output_text=result.output_text,
        deterministic_passed=result.deterministic_passed,
        assertion_errors=list(result.assertion_errors or []),
        judge_score=result.judge_score,
        judge_reason=result.judge_reason,
        passed=result.passed,
        latency_ms=result.latency_ms,
    )


@router.get("/compare", response_model=RunComparisonResponse)
async def compare_runs(
    baseline_id: Optional[UUID] = Query(default=None),
    candidate_id: Optional[UUID] = Query(default=None),
    base_id: Optional[UUID] = Query(default=None, include_in_schema=False),
    target_id: Optional[UUID] = Query(default=None, include_in_schema=False),
    db: AsyncSession = Depends(get_db),
) -> RunComparisonResponse:
    """
    Compare two runs (baseline_id vs candidate_id) within the same suite and return
    per-case FIXED, REGRESSION, PASS, FAIL statuses plus pass-rate and latency deltas.
    """
    resolved_baseline = baseline_id or base_id
    resolved_candidate = candidate_id or target_id
    if resolved_baseline is None or resolved_candidate is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Both baseline_id and candidate_id query parameters are required.",
        )

    baseline_run = await db.get(EvalRun, resolved_baseline)
    if baseline_run is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Baseline run {resolved_baseline} not found.",
        )

    candidate_run = await db.get(EvalRun, resolved_candidate)
    if candidate_run is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Candidate run {resolved_candidate} not found.",
        )

    if baseline_run.suite_id != candidate_run.suite_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot compare runs from different suites.",
        )

    base_rows = (
        await db.execute(
            select(EvalResult, TestCase.name, TestCase.created_at)
            .join(TestCase, EvalResult.case_id == TestCase.id)
            .where(EvalResult.run_id == resolved_baseline)
        )
    ).all()
    cand_rows = (
        await db.execute(
            select(EvalResult, TestCase.name, TestCase.created_at)
            .join(TestCase, EvalResult.case_id == TestCase.id)
            .where(EvalResult.run_id == resolved_candidate)
        )
    ).all()

    base_by_case: dict[UUID, EvalResult] = {}
    cand_by_case: dict[UUID, EvalResult] = {}
    case_meta: dict[UUID, tuple[str, Any]] = {}

    for res, case_name, created_at in base_rows:
        base_by_case[res.case_id] = res
        case_meta[res.case_id] = (case_name, created_at)
    for res, case_name, created_at in cand_rows:
        cand_by_case[res.case_id] = res
        case_meta[res.case_id] = (case_name, created_at)

    ordered_case_ids = sorted(
        case_meta.keys(),
        key=lambda cid: case_meta[cid][1],
    )

    counts = {"FIXED": 0, "REGRESSION": 0, "PASS": 0, "FAIL": 0}
    case_diffs: list[CompareCaseDiff] = []

    for cid in ordered_case_ids:
        case_name, _ = case_meta[cid]
        base_res = base_by_case.get(cid)
        cand_res = cand_by_case.get(cid)

        diff_status = _classify_diff(
            baseline_passed=base_res.passed if base_res else None,
            candidate_passed=cand_res.passed if cand_res else None,
        )
        counts[diff_status] += 1

        latency_delta = (
            cand_res.latency_ms - base_res.latency_ms
            if base_res is not None and cand_res is not None
            else None
        )

        case_diffs.append(
            CompareCaseDiff(
                case_id=cid,
                case_name=case_name,
                diff_status=diff_status,
                latency_delta_ms=latency_delta,
                baseline=_to_snapshot(base_res) if base_res else None,
                candidate=_to_snapshot(cand_res) if cand_res else None,
            )
        )

    return RunComparisonResponse(
        baseline_run=EvalRunSummary.model_validate(baseline_run),
        candidate_run=EvalRunSummary.model_validate(candidate_run),
        pass_rate_delta=round(candidate_run.pass_rate - baseline_run.pass_rate, 2),
        avg_latency_delta_ms=candidate_run.avg_latency_ms - baseline_run.avg_latency_ms,
        summary=CompareSummaryCounts(
            fixed=counts["FIXED"],
            regressions=counts["REGRESSION"],
            passed=counts["PASS"],
            failed=counts["FAIL"],
        ),
        cases=case_diffs,
    )


@router.get("/{run_id}", response_model=EvalRunDetail)
async def get_run_detail(
    run_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> EvalRunDetail:
    """Return run metadata and all associated eval_results joined with test case names."""
    eval_run = await db.get(EvalRun, run_id)
    if eval_run is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Run {run_id} not found.",
        )

    rows = (
        await db.execute(
            select(EvalResult, TestCase.name)
            .join(TestCase, EvalResult.case_id == TestCase.id)
            .where(EvalResult.run_id == run_id)
            .order_by(TestCase.created_at.asc())
        )
    ).all()

    results = [
        EvalResultDetail(
            id=res.id,
            run_id=res.run_id,
            case_id=res.case_id,
            case_name=case_name,
            output_text=res.output_text,
            deterministic_passed=res.deterministic_passed,
            assertion_errors=list(res.assertion_errors or []),
            judge_score=res.judge_score,
            judge_reason=res.judge_reason,
            passed=res.passed,
            latency_ms=res.latency_ms,
        )
        for res, case_name in rows
    ]

    summary = EvalRunSummary.model_validate(eval_run)
    return EvalRunDetail(**summary.model_dump(), results=results)
