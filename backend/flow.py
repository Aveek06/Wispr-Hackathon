"""Wispr Flow: mint a short-lived client token so the API key never reaches the browser."""
import uuid

import httpx

from . import config

BASE = "https://platform-api.wisprflow.ai/api/v1/dash"
TOKEN_SECONDS = 600


class FlowKeyNotSet(Exception):
    pass


class FlowError(Exception):
    pass


async def create_client_token() -> dict:
    key = config.flow_api_key()
    if not key:
        raise FlowKeyNotSet("FLOW_API_KEY")
    body = {"client_id": f"scamchecker-{uuid.uuid4().hex[:12]}", "duration_secs": TOKEN_SECONDS}
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            response = await client.post(
                f"{BASE}/generate_access_token",
                headers={"Authorization": f"Bearer {key}"},
                json=body,
            )
    except httpx.HTTPError as exc:
        raise FlowError(type(exc).__name__) from exc
    if response.status_code != 200:
        raise FlowError(f"http {response.status_code}")
    try:
        data = response.json()
        return {"access_token": data["access_token"], "expires_in": data.get("expires_in", TOKEN_SECONDS)}
    except (KeyError, ValueError, TypeError) as exc:
        raise FlowError("bad token response") from exc
