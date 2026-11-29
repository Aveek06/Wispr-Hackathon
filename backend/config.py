import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = Path(__file__).resolve().parent
SAFE_OFF_FLAG = BACKEND_DIR / "safe_verdict_off.flag"


def env(name: str, default: str = "") -> str:
    value = os.environ.get(name, "")
    value = value.strip() if value else ""
    return value or default


def strip_bearer(value: str) -> str:
    value = value.strip()
    if value.lower().startswith("bearer "):
        value = value[7:].strip()
    return value


def flow_api_key() -> str:
    return strip_bearer(env("FLOW_API_KEY"))


def llm_provider() -> str:
    return env("LLM_PROVIDER", "gemini").lower()


def llm_model() -> str:
    return env("LLM_MODEL", "gemini-3.5-flash-lite")


def llm_api_key() -> str:
    if llm_provider() == "gemini":
        return env("GEMINI_API_KEY")
    return ""


def thinking_budget() -> int | None:
    raw = env("LLM_THINKING_BUDGET")
    if not raw:
        return None
    try:
        return int(raw)
    except ValueError:
        return None


def thinking_level() -> str | None:
    level = env("LLM_THINKING_LEVEL").lower()
    return level if level in {"minimal", "low", "medium", "high"} else None


def rate_limit_per_minute() -> int:
    """Checks allowed per visitor per minute. 0 turns the limit off."""
    try:
        return int(env("RATE_LIMIT_PER_MIN", "60"))
    except ValueError:
        return 60


def safe_verdict_enabled() -> bool:
    if SAFE_OFF_FLAG.exists():
        return False
    return env("SAFE_VERDICT_ENABLED", "true").lower() not in {"0", "false", "no", "off"}
