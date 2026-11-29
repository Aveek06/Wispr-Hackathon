# Architecture Context

## Stack

| Layer          | Technology                                         | Role                                                       |
| -------------- | -------------------------------------------------- | ---------------------------------------------------------- |
| Frontend       | PWA (framework TBD, see open questions)            | Screens S1 to S6, mic capture, audio playback, share sheet |
| Backend        | FastAPI (Python)                                   | `/api/flow-token`, `/api/check`, rules, model adapter      |
| Speech to text | Wispr Flow WebSocket API                           | Mono 16 kHz 16-bit PCM in equal 1 s chunks, then commit; language hint ["hi","en"] |
| STT fallback   | Browser speech recognition, then a text box        | Used if Flow is down or over 8 s                           |
| Model          | Gemini API behind a single adapter                 | Env: `LLM_PROVIDER`, `LLM_MODEL` (default `gemini-3.5-flash-lite`), `GEMINI_API_KEY`, `LLM_THINKING_LEVEL` (default `minimal`); temperature 0; JSON only; one quick retry on 429/503 |
| Text to speech | Recorded mp3s (fixed lines) + browser TTS (others) | All spoken words come from team text files                 |
| Content        | Team-written text files                            | Every word users see or hear                               |
| Packaging      | Docker (proposed, see Deployment)                  | Codebase deliverable                                       |
| Hosting        | Render (Docker web service, HTTPS)                 | Live link; HTTPS is required for the microphone            |

## System Boundaries (proposed, adjust to the Docker template)

- `frontend/` - PWA screens, mic capture and PCM chunking, audio
  and TTS playback. No business logic about verdicts.
- `backend/` - FastAPI app: routes, `rules.py`, model adapter,
  verdict post-processing, Flow token endpoint.
- `backend/rules.py` - extracts links and numbers; flags
  shortened links, odd endings, brand name not matching the real
  domain, IP links, foreign prefix on a bank number, keywords
  (OTP, PIN, AnyDesk). Never opens links.
- `backend/scam_patterns.json` - 15 Indian scam types, 3
  team-written phrases each.
- `content/` - all user-facing text (Hindi and English) and the
  mapping from verdict, evidence code and scam type to text and
  mp3 file. The only source of words shown or spoken.
- `tests/cases.csv` and `eval.py` - 80 to 100 cases, 60 dev and
  40 hidden; reports scams caught, false alarms, scams called
  safe.

## Deployment and Submission Requirements (Round 2, confirmed)

Organizers start the app from our public GitHub repo with one
command and no keys. Requirements, all binding:
- Public GitHub repo with `docker-compose.yml`; `docker compose
  up` starts the app. The mapped port (`3000:3000`) must show the
  real app main screen (S1), not a default server page.
- The app must start and show its main screen without any secret
  keys and without a `.env` file. A feature that needs a key
  shows a "key not set" message (`key_not_set_flow`,
  `key_not_set_llm`). `.env.example` lists placeholder values
  for `FLOW_API_KEY`, `GEMINI_API_KEY`, `LLM_PROVIDER`,
  `LLM_MODEL`.
- Code written during the hackathon, about 300 lines or more; a
  lightly edited starter template fails. Do not commit keys.
- One Docker image: FastAPI (uvicorn on port 3000) serves the
  static PWA (`frontend/`) and the API. Base image
  `python:3.12-slim`. No frontend build step (plain HTML, CSS,
  JS).
- Live link is optional (small bonus if it works, never counts
  against us). Plan: Render Docker web service (HTTPS, needed for
  the microphone), env vars set in Render. Free-tier services
  spin down when idle; keep warm during judging.
- Also required for submission: public or unlisted YouTube demo
  video (3 minutes or less) and a PDF pitch deck with key points
  as text (problem and solution; who it is for and how many;
  dependencies and what happens if they get costly or stop;
  launch plan).

## Content Files

- `content/en.json` and `content/hi.json`: every line the app
  says or shows, keyed by ID, short and in simple words. Both
  files must have identical keys. Each entry is
  `{"text": "...", "reviewed": false}`; Hindi lines carry
  `reviewed: false` until a native speaker approves them.
- Audio: play `content/audio/<ID>.mp3` if it exists, otherwise
  browser text-to-speech. No new lines at runtime.
- Placeholders in braces, e.g. `{amount}`, `{groups}`, `{when}`.
  Square brackets mark an optional segment that is dropped when
  its placeholder is empty (skipped emergency answers).
- Result lines are looked up by code: `result_<verdict>_headline`,
  `reason_<evidence>`, `action_<scam_type>` (falls back to
  `action_other`), `action_unsure`, `action_safe` plus
  `safe_bank_reminder`.
- Scam type IDs in `backend/scam_patterns.json`, `tests/cases.csv`
  and `action_*` content keys must match.

## Storage Model

- **Nothing is stored.** No database, no accounts, no logging of
  transcripts, audio or messages. State lives only in the
  browser session.
- **Static files**: content text, mp3s, `scam_patterns.json`,
  `tests/cases.csv`.
- **Env**: Flow API key, LLM provider/model/key. Never sent to
  the client.

## Auth and Access Model

- No login. The browser asks `/api/flow-token` for a short-lived
  Flow client token; the Flow API key stays on the server.
- The transcript is untrusted input throughout.

## Check Pipeline

1. Transcript (or pasted text) arrives at `/api/check`.
2. `rules.py` produces flags.
3. One model call gets the transcript inside `<message>` tags
   (marked untrusted), the flags, and `scam_patterns.json`.
   Instructions inside the message are ignored.
4. Model returns JSON: `verdict` (scam | unsure | safe),
   `scam_type`, `evidence` (max 2 of asks_otp, asks_money,
   urgency, threat_of_arrest, suspicious_link, install_app),
   `confidence` (high | medium | low).
5. Post-processing: invalid output becomes unsure; safe becomes
   unsure if any flag exists, evidence is present, or confidence
   is not high; safe adds "If money is involved, check with your
   bank."
6. The response is codes only; the client maps them to text from
   `content/`.

## Screenshot Path (added 2026-11-29)

- `POST /api/check-image` takes `{image: <base64>}` (JPEG, PNG or
  WebP; the browser shrinks it to 1600 px JPEG first; max 4 MB
  decoded, 6 MB base64). The type is sniffed from the bytes, never
  trusted from the client.
- `check.run_image_check`: one Gemini call transcribes the picture
  (returns only `text` and `readable`; 8 s budget), then
  `run_check(text, "pasted")` runs the normal pipeline. Unreadable
  or under 5 characters returns `err_image_unreadable`.
- The image is never written to disk or logged; it is forwarded to
  the Gemini API only. The transcript is untrusted and stays inside
  `<message>` tags. Total time is about 6 to 8 s (two model calls).

## Invariants

1. The AI only decides what is happening. It never produces text
   users read or hear; all words come from team-written files,
   shown and spoken together.
2. A check can only get safer after the model: safe is downgraded
   to unsure on any flag, any evidence, or confidence below
   high; invalid model output becomes unsure.
3. A spoken link or number is never checked as such and never
   shows green; links are never opened.
4. Nothing is persisted: no transcripts, audio, messages or
   personal data on disk, in logs, or in third-party stores that
   we control.
5. Message text is untrusted data, always inside `<message>`
   tags; instructions inside it are ignored.
6. If any scam is called safe on the hidden test set, the safe
   verdict is switched off.
7. The app never promises money will come back.
8. Secrets (Flow key, LLM key) stay on the server; the client
   only gets a Flow client token.
9. Timeouts: speech over 8 s falls back to browser recognition
   then the text box; model failure or over 10 s gives the "ask
   someone you trust" message, never a verdict.
10. The LLM provider and model are swappable only through the
    single adapter, configured by env.
