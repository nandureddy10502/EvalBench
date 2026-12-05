from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models import EvalRun, Suite, TestCase
from app.schemas import (
    EvalRunSummary,
    SuiteDetail,
    SuiteSummary,
    TestCaseCreate,
    TestCaseResponse,
)

router = APIRouter(prefix="/api/suites", tags=["suites"])


@router.get("", response_model=list[SuiteSummary])
async def list_suites(db: AsyncSession = Depends(get_db)) -> list[SuiteSummary]:
    """List all evaluation suites with test case count and latest run pass rate."""
    suites_result = await db.execute(select(Suite).order_by(Suite.created_at.asc()))
    suites = suites_result.scalars().all()

    if not suites:
        return []

    counts_result = await db.execute(
        select(TestCase.suite_id, func.count(TestCase.id)).group_by(TestCase.suite_id)
    )
    case_counts = dict(counts_result.all())

    runs_result = await db.execute(
        select(EvalRun).order_by(EvalRun.suite_id, EvalRun.created_at.desc())
    )
    latest_runs: dict[UUID, EvalRun] = {}
    for run in runs_result.scalars().all():
        if run.suite_id not in latest_runs:
            latest_runs[run.suite_id] = run

    summaries: list[SuiteSummary] = []
    for suite in suites:
        latest_run = latest_runs.get(suite.id)
        summaries.append(
            SuiteSummary(
                id=suite.id,
                name=suite.name,
                description=suite.description,
                created_at=suite.created_at,
                test_case_count=case_counts.get(suite.id, 0),
                latest_pass_rate=latest_run.pass_rate if latest_run else None,
                latest_run_id=latest_run.id if latest_run else None,
                latest_run_label=latest_run.label if latest_run else None,
            )
        )
    return summaries


@router.get("/{suite_id}", response_model=SuiteDetail)
async def get_suite_detail(
    suite_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> SuiteDetail:
    """Return full suite metadata, prompt presets, ordered test cases, and run history."""
    result = await db.execute(
        select(Suite)
        .where(Suite.id == suite_id)
        .options(
            selectinload(Suite.test_cases),
            selectinload(Suite.eval_runs),
        )
    )
    suite = result.scalar_one_or_none()
    if suite is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Suite {suite_id} not found.",
        )

    return SuiteDetail(
        id=suite.id,
        name=suite.name,
        description=suite.description,
        default_prompt_v1=suite.default_prompt_v1,
        improved_prompt_v2=suite.improved_prompt_v2,
        created_at=suite.created_at,
        test_cases=[
            TestCaseResponse.model_validate(tc) for tc in suite.test_cases
        ],
        runs=[EvalRunSummary.model_validate(run) for run in suite.eval_runs],
    )


@router.post(
    "/{suite_id}/cases",
    response_model=TestCaseResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_test_case(
    suite_id: UUID,
    payload: TestCaseCreate,
    db: AsyncSession = Depends(get_db),
) -> TestCaseResponse:
    """Create and persist a new test case inside the specified suite."""
    suite_exists = await db.scalar(select(Suite.id).where(Suite.id == suite_id))
    if suite_exists is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Suite {suite_id} not found.",
        )

    test_case = TestCase(
        suite_id=suite_id,
        name=payload.name.strip(),
        input_text=payload.input_text.strip(),
        assertions_json=payload.assertions_json.model_dump(),
        rubric=payload.rubric.strip(),
    )
    db.add(test_case)
    await db.commit()
    await db.refresh(test_case)
    return TestCaseResponse.model_validate(test_case)
