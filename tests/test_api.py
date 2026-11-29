from fastapi.testclient import TestClient

from backend.main import app

client = TestClient(app)


def test_main_screen_served_without_any_keys(monkeypatch):
    for name in ("FLOW_API_KEY", "GEMINI_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    page = client.get("/")
    assert page.status_code == 200
    assert 'data-screen="home"' in page.text
    assert client.get("/content/en.json").status_code == 200
    assert client.get("/content/hi.json").status_code == 200


def test_health_reports_missing_keys(monkeypatch):
    for name in ("FLOW_API_KEY", "GEMINI_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    body = client.get("/api/health").json()
    assert body["flow_configured"] is False and body["llm_configured"] is False


def test_flow_token_key_not_set(monkeypatch):
    monkeypatch.delenv("FLOW_API_KEY", raising=False)
    res = client.post("/api/flow-token")
    assert res.status_code == 503 and res.json() == {"status": "key_not_set_flow"}


def test_check_key_not_set(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    res = client.post("/api/check", json={"text": "someone asked for my OTP", "input_type": "spoken"})
    assert res.status_code == 200 and res.json() == {"status": "key_not_set_llm"}


TINY_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="


def test_check_image_key_not_set(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    res = client.post("/api/check-image", json={"image": TINY_PNG})
    assert res.status_code == 200 and res.json() == {"status": "key_not_set_llm"}


def test_check_image_rejects_non_images_without_calling_the_model(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "placeholder")
    unreadable = {"status": "err_image_unreadable"}
    assert client.post("/api/check-image", json={"image": "not base64 !!!"}).json() == unreadable
    assert client.post("/api/check-image", json={"image": "aGVsbG8gd29ybGQ="}).json() == unreadable
    assert client.post("/api/check-image", json={"image": ""}).status_code == 422


def test_check_image_rejects_oversized_body():
    assert client.post("/api/check-image", json={"image": "A" * 6_000_001}).status_code == 422


def test_check_validates_input():
    assert client.post("/api/check", json={"text": ""}).status_code == 422
    assert client.post("/api/check", json={"text": "x" * 2001}).status_code == 422
    assert client.post("/api/check", json={"text": "hello", "input_type": "bad"}).status_code == 422
