from datetime import datetime
import uuid

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Suite(Base):
    """Evaluation suite grouping test cases and v1/v2 prompt presets."""

    __tablename__ = "suites"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    name: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    default_prompt_v1: Mapped[str] = mapped_column(Text, nullable=False)
    improved_prompt_v2: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    test_cases: Mapped[list["TestCase"]] = relationship(
        "TestCase",
        back_populates="suite",
        cascade="all, delete-orphan",
        order_by="TestCase.created_at.asc()",
    )
    eval_runs: Mapped[list["EvalRun"]] = relationship(
        "EvalRun",
        back_populates="suite",
        cascade="all, delete-orphan",
        order_by="EvalRun.created_at.desc()",
    )


class TestCase(Base):
    """Individual test case with fixed input, deterministic assertions, and judge rubric."""

    __tablename__ = "test_cases"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    suite_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("suites.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    input_text: Mapped[str] = mapped_column(Text, nullable=False)
    assertions_json: Mapped[dict] = mapped_column(
        JSONB, nullable=False, default=dict
    )
    rubric: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    suite: Mapped["Suite"] = relationship("Suite", back_populates="test_cases")
    eval_results: Mapped[list["EvalResult"]] = relationship(
        "EvalResult",
        back_populates="test_case",
        cascade="all, delete-orphan",
    )


class EvalRun(Base):
    """Immutable snapshot of a prompt evaluation run and aggregate metrics."""

    __tablename__ = "eval_runs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    suite_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("suites.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    label: Mapped[str] = mapped_column(Text, nullable=False)
    prompt_text: Mapped[str] = mapped_column(Text, nullable=False)
    model_name: Mapped[str] = mapped_column(Text, nullable=False)
    pass_rate: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    avg_latency_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_cases: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    passed_cases: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="running")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    suite: Mapped["Suite"] = relationship("Suite", back_populates="eval_runs")
    eval_results: Mapped[list["EvalResult"]] = relationship(
        "EvalResult",
        back_populates="eval_run",
        cascade="all, delete-orphan",
    )


class EvalResult(Base):
    """Per-case raw output, deterministic checks, LLM judge verdict, and latency."""

    __tablename__ = "eval_results"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    run_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("eval_runs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("test_cases.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    output_text: Mapped[str] = mapped_column(Text, nullable=False)
    deterministic_passed: Mapped[bool] = mapped_column(Boolean, nullable=False)
    assertion_errors: Mapped[list] = mapped_column(
        JSONB, nullable=False, default=list
    )
    judge_score: Mapped[int] = mapped_column(Integer, nullable=False)
    judge_reason: Mapped[str] = mapped_column(Text, nullable=False)
    passed: Mapped[bool] = mapped_column(Boolean, nullable=False)
    latency_ms: Mapped[int] = mapped_column(Integer, nullable=False)

    eval_run: Mapped["EvalRun"] = relationship("EvalRun", back_populates="eval_results")
    test_case: Mapped["TestCase"] = relationship("TestCase", back_populates="eval_results")
