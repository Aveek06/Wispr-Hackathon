"""Single adapter for the language model. Provider and model come from env."""
import asyncio
import json

import httpx

from . import config


class KeyNotSet(Exception):
    pass


class LLMError(Exception):
    pass


async def generate_json(
    system: str,
    user: str,
    schema: dict,
    timeout: float = 9.0,
    image: tuple[str, str] | None = None,
) -> dict | None:
    """Return the parsed JSON object, or None if the model's text is not valid JSON.

    `image` is an optional (mime type, base64 data) pair sent alongside the text.
    """
    provider = config.llm_provider()
    if provider != "gemini":
        raise LLMError(f"unsupported provider: {provider}")
    key = config.llm_api_key()
    if not key:
        raise KeyNotSet("GEMINI_API_KEY")

    generation = {
        "temperature": 0,
        "responseMimeType": "application/json",
        "responseSchema": schema,
    }
    level = config.thinking_level()
    budget = config.thinking_budget()
    if level:
        generation["thinkingConfig"] = {"thinkingLevel": level}
    elif budget is not None:
        generation["thinkingConfig"] = {"thinkingBudget": budget}

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{config.llm_model()}:generateContent"
    parts = [{"inlineData": {"mimeType": image[0], "data": image[1]}}] if image else []
    parts.append({"text": user})
    body = {
        "systemInstruction": {"parts": [{"text": system}]},
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": generation,
    }
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(url, headers={"x-goog-api-key": key}, json=body)
            if response.status_code in (429, 503):  # temporary overload: one quick retry
                await asyncio.sleep(0.5)
                response = await client.post(url, headers={"x-goog-api-key": key}, json=body)
    except httpx.HTTPError as exc:
        raise LLMError(type(exc).__name__) from exc
    if response.status_code != 200:
        raise LLMError(f"http {response.status_code}")
    try:
        text = response.json()["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError, ValueError, TypeError):
        return None
    try:
        parsed = json.loads(text)
    except ValueError:
        return None
    return parsed if isinstance(parsed, dict) else None
