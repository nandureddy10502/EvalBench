import asyncio
from dataclasses import dataclass
import json
import random
import re
import time
from typing import Any, Awaitable, Callable, TypeVar
from uuid import UUID

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from app.config import settings

T = TypeVar("T")

MAX_CONCURRENT_CASES = 2
MAX_RETRY_ATTEMPTS = 3
BASE_BACKOFF_SECONDS = 2.0


class JudgeVerdict(BaseModel):
    """Structured JSON schema returned by Gemini LLM-as-a-Judge."""

    score: int = Field(..., ge=1, le=5, description="Score from 1 (fail) to 5 (excellent)")
    reason: str = Field(..., description="Concise 1-sentence justification for the score")


@dataclass
class CaseEvaluationOutcome:
    """Computed evaluation result for a single test case before DB persistence."""

    case_id: UUID
    case_name: str
    output_text: str
    deterministic_passed: bool
    assertion_errors: list[str]
    judge_score: int
    judge_reason: str
    passed: bool
    latency_ms: int


def evaluate_deterministic(
    output_text: str,
    assertions: dict[str, Any],
    latency_ms: int,
) -> tuple[bool, list[str]]:
    """
    Run deterministic assertions against a model output and return (passed, errors).
    Evaluates: require_json, required_keys, must_match_regex, must_not_match_regex, max_latency_ms.
    """
    errors: list[str] = []
    require_json = bool(assertions.get("require_json", False))
    required_keys: list[str] = list(assertions.get("required_keys") or [])
    must_match: list[str] = list(assertions.get("must_match_regex") or [])
    must_not_match: list[str] = list(assertions.get("must_not_match_regex") or [])
    max_latency_ms = int(assertions.get("max_latency_ms", 5000))

    parsed_json: Any = None
    json_valid = False

    if require_json or required_keys:
        try:
            parsed_json = json.loads(output_text.strip())
            json_valid = True
        except json.JSONDecodeError:
            errors.append("Response is not valid JSON")

    if required_keys and json_valid:
        if not isinstance(parsed_json, dict):
            errors.append("Expected a JSON object for required_keys validation")
        else:
            for key in required_keys:
                if key not in parsed_json:
                    errors.append(f"Missing required JSON key: {key}")

    for pattern in must_match:
        try:
            if not re.search(pattern, output_text, flags=re.IGNORECASE):
                errors.append(f"Missing regex match: {pattern}")
        except re.error as exc:
            errors.append(f"Invalid must_match_regex '{pattern}': {exc}")

    for pattern in must_not_match:
        try:
            if re.search(pattern, output_text, flags=re.IGNORECASE):
                errors.append(f"Matched forbidden regex: {pattern}")
        except re.error as exc:
            errors.append(f"Invalid must_not_match_regex '{pattern}': {exc}")

    if latency_ms > max_latency_ms:
        errors.append(f"Latency {latency_ms}ms exceeded max {max_latency_ms}ms")

    return len(errors) == 0, errors


def _sanitize_error_message(exc: Exception, api_key: str) -> str:
    """Format an exception message without ever exposing an API key."""
    msg = f"{type(exc).__name__}: {exc}"
    if api_key:
        msg = msg.replace(api_key, "***")
    return msg[:220]


RETRYABLE_STATUS_CODES = {429, 500, 503}


def _is_retryable_gemini_error(exc: Exception) -> bool:
    """
    Return True when an exception represents a transient Gemini error:
    HTTP 429 (RESOURCE_EXHAUSTED), HTTP 503 (UNAVAILABLE), or HTTP 500 (ServerError / INTERNAL).
    """
    status_code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    if status_code in RETRYABLE_STATUS_CODES:
        return True
    if type(exc).__name__ == "ServerError":
        return True
    text = str(exc).upper()
    return any(
        marker in text
        for marker in (
            "429",
            "503",
            "500",
            "RESOURCE_EXHAUSTED",
            "RATE_LIMIT",
            "UNAVAILABLE",
            "OVERLOADED",
            "SERVERERROR",
            "INTERNAL",
        )
    )


async def _call_with_backoff(
    fn: Callable[[], Awaitable[T]],
    max_attempts: int = MAX_RETRY_ATTEMPTS,
) -> T:
    """Execute an async Gemini call with exponential backoff retries on transient 429/500/503 responses."""
    last_exc: Exception | None = None
    for attempt in range(max_attempts):
        try:
            return await fn()
        except Exception as exc:
            last_exc = exc
            if not _is_retryable_gemini_error(exc) or attempt == max_attempts - 1:
                raise
            delay = BASE_BACKOFF_SECONDS * (2**attempt) + random.uniform(0.1, 0.6)
            await asyncio.sleep(delay)

    assert last_exc is not None
    raise last_exc


async def _generate_candidate_response(
    client: genai.Client,
    model_name: str,
    system_prompt: str,
    user_input: str,
) -> tuple[str, int]:
    """Run the prompt under test against Gemini and return (output_text, latency_ms)."""

    async def _invoke() -> tuple[str, int]:
        start = time.perf_counter()
        response = await client.aio.models.generate_content(
            model=model_name,
            contents=user_input,
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
                temperature=0.2,
            ),
        )
        latency_ms = max(1, int((time.perf_counter() - start) * 1000))
        return (response.text or "").strip(), latency_ms

    return await _call_with_backoff(_invoke)


async def _judge_response(
    client: genai.Client,
    judge_model: str,
    user_input: str,
    rubric: str,
    output_text: str,
    deterministic_errors: list[str],
) -> JudgeVerdict:
    """Grade a candidate response using Gemini structured JSON LLM-as-a-Judge."""
    judge_system_prompt = (
        "You are an impartial, strict QA evaluator grading an LLM response against a rubric. "
        "Return a JSON object with 'score' (integer 1 to 5, where >= 4 means pass) and "
        "'reason' (exactly one concise sentence explaining the grade)."
    )
    deterministic_note = (
        "None" if not deterministic_errors else "; ".join(deterministic_errors)
    )
    judge_payload = (
        f"Test Input:\n{user_input}\n\n"
        f"Grading Rubric:\n{rubric}\n\n"
        f"Model Output:\n{output_text}\n\n"
        f"Deterministic Assertion Failures:\n{deterministic_note}\n"
    )

    async def _invoke() -> JudgeVerdict:
        response = await client.aio.models.generate_content(
            model=judge_model,
            contents=judge_payload,
            config=types.GenerateContentConfig(
                system_instruction=judge_system_prompt,
                temperature=0.0,
                response_mime_type="application/json",
                response_schema=JudgeVerdict,
            ),
        )
        raw_text = (response.text or "").strip()
        if response.parsed is not None and isinstance(response.parsed, JudgeVerdict):
            verdict = response.parsed
        else:
            verdict = JudgeVerdict.model_validate_json(raw_text)
        clamped_score = max(1, min(5, int(verdict.score)))
        reason = verdict.reason.strip() or "No rationale provided by judge."
        return JudgeVerdict(score=clamped_score, reason=reason)

    return await _call_with_backoff(_invoke)


async def evaluate_single_case(
    semaphore: asyncio.Semaphore,
    client: genai.Client,
    api_key: str,
    model_name: str,
    prompt_text: str,
    case_id: UUID,
    case_name: str,
    input_text: str,
    assertions_json: dict[str, Any],
    rubric: str,
) -> CaseEvaluationOutcome:
    """
    Execute generation, deterministic checks, and LLM-as-a-Judge for one test case
    under the bounded asyncio.Semaphore(2).
    """
    async with semaphore:
        try:
            output_text, latency_ms = await _generate_candidate_response(
                client=client,
                model_name=model_name,
                system_prompt=prompt_text,
                user_input=input_text,
            )
        except Exception as exc:
            err_msg = _sanitize_error_message(exc, api_key)
            return CaseEvaluationOutcome(
                case_id=case_id,
                case_name=case_name,
                output_text=f"[Generation Error] {err_msg}",
                deterministic_passed=False,
                assertion_errors=[f"Model generation failed: {err_msg}"],
                judge_score=1,
                judge_reason="Evaluation failed because Gemini generation returned an error.",
                passed=False,
                latency_ms=0,
            )

        deterministic_passed, assertion_errors = evaluate_deterministic(
            output_text=output_text,
            assertions=assertions_json,
            latency_ms=latency_ms,
        )

        judge_model = settings.GEMINI_MODEL or model_name
        try:
            verdict = await _judge_response(
                client=client,
                judge_model=judge_model,
                user_input=input_text,
                rubric=rubric,
                output_text=output_text,
                deterministic_errors=assertion_errors,
            )
            judge_score = verdict.score
            judge_reason = verdict.reason
        except Exception as exc:
            err_msg = _sanitize_error_message(exc, api_key)
            judge_score = 1
            judge_reason = f"Judge call failed ({err_msg}); marked as fail."

        passed = bool(deterministic_passed and judge_score >= 4)
        return CaseEvaluationOutcome(
            case_id=case_id,
            case_name=case_name,
            output_text=output_text,
            deterministic_passed=deterministic_passed,
            assertion_errors=assertion_errors,
            judge_score=judge_score,
            judge_reason=judge_reason,
            passed=passed,
            latency_ms=latency_ms,
        )


def create_gemini_client(api_key: str) -> genai.Client:
    """Instantiate an async-capable Google GenAI client for a run."""
    return genai.Client(api_key=api_key)
