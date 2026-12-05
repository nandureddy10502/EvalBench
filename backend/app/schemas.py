from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class AssertionsConfig(BaseModel):
    """Deterministic assertion rules evaluated against a model response."""

    require_json: bool = False
    required_keys: list[str] = Field(default_factory=list)
    must_match_regex: list[str] = Field(default_factory=list)
    must_not_match_regex: list[str] = Field(default_factory=list)
    max_latency_ms: int = Field(default=5000, ge=100)


class TestCaseCreate(BaseModel):
    """Payload to append a custom test case to an existing suite."""

    name: str = Field(..., min_length=1, max_length=200)
    input_text: str = Field(..., min_length=1)
    assertions_json: AssertionsConfig = Field(default_factory=AssertionsConfig)
    rubric: str = Field(..., min_length=1)


class TestCaseResponse(BaseModel):
    """Serialized test case record."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    suite_id: UUID
    name: str
    input_text: str
    assertions_json: dict
    rubric: str
    created_at: datetime


class EvalRunSummary(BaseModel):
    """Summary metadata for a historical evaluation run."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    suite_id: UUID
    label: str
    prompt_text: str
    model_name: str
    pass_rate: float
    avg_latency_ms: int
    total_cases: int
    passed_cases: int
    status: str
    created_at: datetime


class SuiteSummary(BaseModel):
    """Suite listing item with test case count and latest run pass rate."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: str
    created_at: datetime
    test_case_count: int
    latest_pass_rate: Optional[float] = None
    latest_run_id: Optional[UUID] = None
    latest_run_label: Optional[str] = None


class SuiteDetail(BaseModel):
    """Full suite details including v1/v2 presets, ordered test cases, and run history."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: str
    default_prompt_v1: str
    improved_prompt_v2: str
    created_at: datetime
    test_cases: list[TestCaseResponse]
    runs: list[EvalRunSummary]


class HealthResponse(BaseModel):
    """Health check response used by frontend cold-start polling."""

    status: str
    db: str


class EvalRunStreamRequest(BaseModel):
    """Request body to launch a live streaming evaluation run."""

    suite_id: UUID
    prompt_text: str = Field(..., min_length=1)
    label: str = Field(default="Eval Run", min_length=1, max_length=200)
    model_name: Optional[str] = Field(default=None, max_length=100)

    @field_validator("prompt_text", "label")
    @classmethod
    def strip_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be empty or whitespace only.")
        return cleaned


class EvalResultDetail(BaseModel):
    """Serialized per-case evaluation result joined with test case metadata."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    run_id: UUID
    case_id: UUID
    case_name: str
    output_text: str
    deterministic_passed: bool
    assertion_errors: list[str]
    judge_score: int
    judge_reason: str
    passed: bool
    latency_ms: int


class EvalRunDetail(EvalRunSummary):
    """Full run details including all per-case evaluation results."""

    results: list[EvalResultDetail]


class CompareCaseSnapshot(BaseModel):
    """Single run's outcome for a specific test case in a comparison diff."""

    output_text: str
    deterministic_passed: bool
    assertion_errors: list[str]
    judge_score: int
    judge_reason: str
    passed: bool
    latency_ms: int


DiffStatus = Literal["FIXED", "REGRESSION", "PASS", "FAIL"]


class CompareCaseDiff(BaseModel):
    """Side-by-side comparison diff for a single test case."""

    case_id: UUID
    case_name: str
    diff_status: DiffStatus
    latency_delta_ms: Optional[int] = None
    baseline: Optional[CompareCaseSnapshot] = None
    candidate: Optional[CompareCaseSnapshot] = None


class CompareSummaryCounts(BaseModel):
    """Aggregate diff counts across all compared test cases."""

    fixed: int
    regressions: int
    passed: int
    failed: int


class RunComparisonResponse(BaseModel):
    """Response contract for GET /api/runs/compare."""

    baseline_run: EvalRunSummary
    candidate_run: EvalRunSummary
    pass_rate_delta: float
    avg_latency_delta_ms: int
    summary: CompareSummaryCounts
    cases: list[CompareCaseDiff]
