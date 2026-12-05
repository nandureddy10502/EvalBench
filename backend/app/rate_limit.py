import asyncio
from collections import defaultdict, deque
import time

from fastapi import HTTPException, Request, status

from app.config import settings

WINDOW_SECONDS = 3600


class InMemoryIPRateLimiter:
    """Sliding-window in-memory IP rate limiter for hosted Gemini demo runs."""

    def __init__(self, max_requests: int, window_seconds: int = WINDOW_SECONDS) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = asyncio.Lock()

    async def check_and_consume(self, client_ip: str) -> None:
        """Record a run attempt for client_ip or raise HTTP 429 if the hourly limit is reached."""
        now = time.monotonic()
        cutoff = now - self.window_seconds

        async with self._lock:
            timestamps = self._hits[client_ip]
            while timestamps and timestamps[0] <= cutoff:
                timestamps.popleft()

            if len(timestamps) >= self.max_requests:
                retry_after = max(1, int(self.window_seconds - (now - timestamps[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=(
                        f"Demo rate limit exceeded ({self.max_requests} runs/hour per IP). "
                        "Provide your own Gemini API key via the X-Gemini-Api-Key header to bypass."
                    ),
                    headers={"Retry-After": str(retry_after)},
                )

            timestamps.append(now)


rate_limiter = InMemoryIPRateLimiter(max_requests=settings.DEMO_RATE_LIMIT_PER_HOUR)


def extract_client_ip(request: Request) -> str:
    """Resolve client IP from X-Forwarded-For (reverse proxy) or direct peer address."""
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        first_ip = forwarded_for.split(",")[0].strip()
        if first_ip:
            return first_ip
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


async def enforce_run_rate_limit(
    request: Request,
    byok_api_key: str | None,
) -> str:
    """
    Resolve the effective Gemini API key and enforce IP rate limiting when using the hosted key.
    Never logs or persists the caller-supplied BYOK key.
    """
    cleaned_byok = (byok_api_key or "").strip()
    if cleaned_byok:
        return cleaned_byok

    hosted_key = settings.GEMINI_API_KEY.strip()
    if not hosted_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "No hosted GEMINI_API_KEY is configured on the server. "
                "Supply your own key using the X-Gemini-Api-Key header."
            ),
        )

    client_ip = extract_client_ip(request)
    await rate_limiter.check_and_consume(client_ip)
    return hosted_key
