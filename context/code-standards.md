# Code Standards

## General

- Keep modules small and single-purpose.
- Fix root causes; do not layer workarounds.
- Do not mix unrelated concerns in one module or route.
- The model never writes user-facing words; code maps codes to
  text from `content/`.
- Store nothing: no databases, no persisted logs of user content.

## Python / FastAPI

- Type hints throughout; Pydantic models for every request and
  response.
- Validate input at the route boundary (length limits on
  transcripts and pasted text) before any logic runs.
- Model output is parsed and validated against the schema
  (verdict, scam_type, evidence max 2 from the allowed list,
  confidence); anything invalid becomes `unsure`.
- Model access goes through one adapter; provider and model come
  from env. Temperature 0, JSON only.
- Enforce the timeouts (model 10 s) in the adapter; on failure
  return a distinct error code, never a guessed verdict.
- Never fetch or open a link found in a message.
- Do not log transcripts, messages or audio.

## Frontend (PWA)

- Language/framework per Docker template (TBD); default to plain
  HTML, CSS and JS if unconstrained.
- All strings come from `content/`; no inline user-facing text in
  code.
- Show and speak the same words together (one helper does both).
- Handle every failure path from `project-overview.md`.
- Audio capture: mono, 16 kHz, 16-bit PCM, sent to Flow in equal
  1 s chunks, then commit.

## Styling

- Use CSS custom property tokens from `ui-context.md`; no
  hardcoded hex values elsewhere.
- Text >= 24 px, buttons >= 72 px tall; no menus.

## API Routes

- `/api/flow-token`: returns a short-lived Flow client token; the
  API key never reaches the client.
- `/api/check`: transcript or pasted text in; codes out (verdict,
  scam_type, evidence, confidence, flags). No prose.
- Consistent, predictable response shapes.

## Data and Storage

- No persistence. Static files only: `content/`,
  `backend/scam_patterns.json`, `tests/cases.csv`.
- Secrets only in env, never committed.

## Testing

- `tests/cases.csv`: 80 to 100 cases, 60 dev and 40 hidden
  (English, Hindi, Hinglish). Do not tune prompts or rules on the
  hidden 40.
- `eval.py` reports scams caught, false alarms, scams called safe.
- Add a unit test for each rule in `rules.py` and each
  post-processing downgrade.

## File Organization

- `frontend/` - PWA screens and audio code
- `backend/` - FastAPI app, `rules.py`, model adapter, patterns
- `content/` - all user-facing text and audio mapping
- `tests/` - `cases.csv` and unit tests
- `context/` - these project docs
