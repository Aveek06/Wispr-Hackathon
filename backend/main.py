import base64
import binascii

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import check, config, flow, ratelimit

app = FastAPI(title="ScamChecker", docs_url=None, redoc_url=None)

RATE_LIMITED = {"status": "rate_limited"}


def too_many(request: Request, bucket: str, divisor: int = 1) -> bool:
    """True if this visitor, or the whole service, has used up its checks for the minute."""
    limit = config.rate_limit_per_minute()
    if limit <= 0:
        return False
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    visitor = forwarded or (request.client.host if request.client else "unknown")
    per_visitor = max(1, limit // divisor)
    # The global cap still holds if someone fakes the forwarded address.
    return not (ratelimit.allow(f"{bucket}:{visitor}", per_visitor) and ratelimit.allow(f"{bucket}:all", limit * 10))


class CheckRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    input_type: str = Field(default="spoken", pattern="^(spoken|pasted)$")
    triage: str | None = Field(default=None, pattern="^(money|otp|link_app)$")


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "flow_configured": bool(config.flow_api_key()),
        "llm_configured": bool(config.llm_api_key()),
        "safe_verdict_enabled": config.safe_verdict_enabled(),
    }


@app.post("/api/check")
async def api_check(req: CheckRequest, request: Request):
    if too_many(request, "check"):
        return JSONResponse(RATE_LIMITED, status_code=429)
    return await check.run_check(req.text, req.input_type, req.triage)


class ImageCheckRequest(BaseModel):
    image: str = Field(min_length=1, max_length=6_000_000, description="base64 of a JPEG, PNG or WebP screenshot")


@app.post("/api/check-image")
async def api_check_image(req: ImageCheckRequest, request: Request):
    if too_many(request, "image", divisor=4):
        return JSONResponse(RATE_LIMITED, status_code=429)
    try:
        data = base64.b64decode(req.image, validate=True)
    except (binascii.Error, ValueError):
        return {"status": "err_image_unreadable"}
    mime = check.sniff_image(data)
    if not mime or len(data) > check.MAX_IMAGE_BYTES:
        return {"status": "err_image_unreadable"}
    return await check.run_image_check(mime, req.image)


@app.post("/api/flow-token")
async def api_flow_token(request: Request):
    if too_many(request, "token"):
        return JSONResponse(RATE_LIMITED, status_code=429)
    try:
        return await flow.create_client_token()
    except flow.FlowKeyNotSet:
        return JSONResponse({"status": "key_not_set_flow"}, status_code=503)
    except flow.FlowError:
        return JSONResponse({"status": "err_speech"}, status_code=502)


if config.ROOT.joinpath("content").is_dir():
    app.mount("/content", StaticFiles(directory=config.ROOT / "content"), name="content")
if config.ROOT.joinpath("frontend").is_dir():
    app.mount("/", StaticFiles(directory=config.ROOT / "frontend", html=True), name="frontend")
