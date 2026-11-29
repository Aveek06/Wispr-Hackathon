"""Small in-memory rate limiter so a public link cannot burn the model quota.

Counters live in memory only, are keyed by a visitor address, and disappear on restart.
Nothing about what people say is recorded.
"""
import time
from collections import deque

WINDOW_SECONDS = 60
MAX_KEYS = 10_000

_hits: dict[str, deque] = {}


def reset() -> None:
    _hits.clear()


def allow(key: str, limit: int, now: float | None = None) -> bool:
    """Record a hit for `key` and say whether it is within `limit` hits per minute."""
    if limit <= 0:
        return True
    now = time.monotonic() if now is None else now
    if len(_hits) > MAX_KEYS:
        _hits.clear()
    window = _hits.setdefault(key, deque())
    while window and now - window[0] >= WINDOW_SECONDS:
        window.popleft()
    if len(window) >= limit:
        return False
    window.append(now)
    return True
