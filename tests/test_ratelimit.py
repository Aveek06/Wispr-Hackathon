from fastapi.testclient import TestClient

from backend import ratelimit
from backend.main import app

client = TestClient(app)


def test_allows_up_to_the_limit_then_blocks():
    assert [ratelimit.allow("a", 3, now=0) for _ in range(4)] == [True, True, True, False]


def test_window_expires():
    for _ in range(2):
        ratelimit.allow("a", 2, now=0)
    assert ratelimit.allow("a", 2, now=30) is False
    assert ratelimit.allow("a", 2, now=61) is True


def test_visitors_are_counted_separately_and_zero_turns_it_off():
    assert ratelimit.allow("a", 1, now=0) and ratelimit.allow("b", 1, now=0)
    assert ratelimit.allow("a", 0, now=0) and ratelimit.allow("a", 0, now=0)


def test_api_returns_429_after_the_limit(monkeypatch):
    monkeypatch.setenv("RATE_LIMIT_PER_MIN", "2")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    body = {"text": "someone asked for my OTP", "input_type": "spoken"}
    statuses = [client.post("/api/check", json=body).status_code for _ in range(3)]
    assert statuses == [200, 200, 429]
    assert client.post("/api/check", json=body).json() == {"status": "rate_limited"}


def test_forwarded_visitors_are_limited_separately(monkeypatch):
    monkeypatch.setenv("RATE_LIMIT_PER_MIN", "1")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    body = {"text": "someone asked for my OTP", "input_type": "spoken"}
    first = client.post("/api/check", json=body, headers={"x-forwarded-for": "1.1.1.1"})
    again = client.post("/api/check", json=body, headers={"x-forwarded-for": "1.1.1.1"})
    other = client.post("/api/check", json=body, headers={"x-forwarded-for": "2.2.2.2"})
    assert (first.status_code, again.status_code, other.status_code) == (200, 429, 200)


def test_image_endpoint_has_a_tighter_limit(monkeypatch):
    monkeypatch.setenv("RATE_LIMIT_PER_MIN", "8")  # images get a quarter of it: 2 a minute
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
    codes = [client.post("/api/check-image", json={"image": png}).status_code for _ in range(3)]
    assert codes == [200, 200, 429]


def test_rate_limit_off_when_zero(monkeypatch):
    monkeypatch.setenv("RATE_LIMIT_PER_MIN", "0")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    body = {"text": "someone asked for my OTP", "input_type": "spoken"}
    assert all(client.post("/api/check", json=body).status_code == 200 for _ in range(5))
