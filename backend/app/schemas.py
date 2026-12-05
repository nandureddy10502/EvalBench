from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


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
