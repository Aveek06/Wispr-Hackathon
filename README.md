# ScamChecker

**Speak, and hear if it is a scam.** A voice-first web app (PWA) that helps older people in India check a suspicious call or message, and if money is lost, report it fast. Built for the Scaler x Wispr Flow hackathon "India Runs on Voice".

A person presses one big button and says what happened, in Hindi, English or Hinglish: "Someone from my bank says my card will be blocked and wants the number from my SMS." The app shows and says a short verdict with one thing to do. If they already shared an OTP or sent money, an emergency flow builds a short script to read to the 1930 cyber crime helpline.

**Live link:** https://scamchecker-l01b.onrender.com (free hosting: if nobody has visited for a while, the first load can take about a minute).

**Core rule:** the AI only decides what is happening. Every word users see or hear comes from text files our team wrote (`content/en.json`, `content/hi.json`), shown as large text and spoken together.

## Run it

You need Docker. No keys, no `.env` file and no setup are required.

```bash
docker compose up --build
```

Then open http://localhost:3000. The main screen loads and works without any key. Without keys, the features that need one show a "key not set" message instead of failing.

To turn on the features that need keys, copy `.env.example` to `.env` and fill in real values. Never commit `.env`.

```bash
cp .env.example .env
docker compose up --build
```

### Environment variables

Every variable is optional. Placeholders are in `.env.example`.

| Variable | What it does | If missing |
| --- | --- | --- |
| `FLOW_API_KEY` | Wispr Flow API key (server side only). Used to mint short-lived browser tokens at `/api/flow-token`. | Voice shows "key not set" and falls back to the browser's speech recognition, then a text box. |
| `GEMINI_API_KEY` | Gemini API key (server side only). Used for the scam check. | The check shows "key not set". |
| `LLM_PROVIDER` | Model provider for the single adapter. Default `gemini`. | Default is used. |
| `LLM_MODEL` | Model name. Default `gemini-3.5-flash-lite`. | Default is used. |
| `LLM_THINKING_LEVEL` | Optional. For Gemini 3 models: `minimal`, `low`, `medium` or `high`. Lower is faster. Default `minimal`. | Default is used. |
| `LLM_THINKING_BUDGET` | Optional integer for older Gemini 2.5 models. Caps thinking tokens. | Not sent. |
| `RATE_LIMIT_PER_MIN` | Checks allowed per visitor per minute (screenshots get a quarter of this). `0` turns it off. Counters live in memory only. | `60`. |
| `SAFE_VERDICT_ENABLED` | Set to `false` to turn off the "looks safe" verdict. Everything safe becomes "not sure". | `true`. |

Keys never reach the browser. The browser only gets a short-lived Wispr Flow token.

## Deploy it (Render)

`render.yaml` describes a Docker web service for [Render](https://render.com). In Render choose New, then Blueprint, pick this repository and apply. Then open the service, go to Environment, and add `GEMINI_API_KEY` (and `FLOW_API_KEY` if you have one). The microphone needs HTTPS, which Render provides. Render's free plan puts the service to sleep when idle, so the first request after a pause can take about a minute.

## How it works

1. **Speak.** Audio goes to Wispr Flow over a WebSocket (mono, 16 kHz, 16-bit PCM in 1 second packets) with a dictionary of scam words (OTP, UPI, KYC, AnyDesk, 1930). If Flow is down, not set up, or slower than 8 seconds, the app uses the browser's speech recognition, then a text box.
2. **Confirm.** The app shows and says what it heard. The person taps Yes or Say it again.
   A person can also tap "Upload a screenshot" (for example of a WhatsApp or SMS message). The picture is shrunk in the browser and sent once to `/api/check-image`. Gemini transcribes the visible text, and that text then goes through exactly the same check as a pasted message. The picture is held in memory only and is never saved, but it is sent to the Gemini API to be read. The screenshot path makes two model calls, so it takes about 6 to 8 seconds.
3. **Check.** `backend/rules.py` extracts links and phone numbers and raises flags (shortened links, fake brand domains, IP links, odd endings, foreign prefix on a bank number, OTP/PIN/AnyDesk keywords). Links are never opened. One model call then gets the message inside `<message>` tags (treated as untrusted), the flags, and `backend/scam_patterns.json` (15 Indian scam types). It returns only a verdict, scam type, up to 2 evidence codes and a confidence.
4. **Safety only goes one way.** An invalid model answer becomes "not sure". "Safe" becomes "not sure" if any rule flag exists, any evidence is present, or confidence is not high. Instructions inside the message are ignored. A safe result always adds "If money is involved, check with your bank."
5. **Off-topic guard.** The model also says whether the text is about a call or message at all. Random letters, chit-chat, questions to the app or requests to write something get "That does not sound like a call or message to check", never a green "safe" screen. It cannot hide a scam: a scam verdict, any rule flag or any evidence overrides it. Text with fewer than three letters or digits is turned away without a model call.
5. **Answer.** The result is a full-screen colour (red scam, amber not sure, green looks safe) with a headline, at most 2 reasons and one action, shown and spoken from the content files.
6. **Emergency.** Six skippable questions (what was given, bank, amount, when, 12-digit transaction number, scammer's number or UPI ID), read back to confirm, then a card to say when calling 1930. The app never promises money will come back.

When things go wrong the app says what to do next: noise or silence, misheard speech, an unsupported language, a spoken link or number (it asks the person to paste the message instead), a speech service outage, or a model failure.

Nothing is stored: no accounts, no database, no logs of what people say.

## Content and audio

- `content/en.json` and `content/hi.json` hold every line the app says or shows, keyed by ID. Both files have identical keys. Every Hindi line is marked `"reviewed": false` until a native speaker approves it.
- If `content/audio/<lang>/<ID>.mp3` exists it is played; otherwise the browser's text to speech reads the line. No new lines are made up at run time.

## Tests

```bash
pip install -r requirements-dev.txt
python -m pytest -q          # backend, rules, content and API tests
GEMINI_API_KEY=... python eval.py --split all
```

`tests/cases.csv` has 100 cases in English, Hindi and Hinglish: 60 dev and 40 hidden. `eval.py` reports scams caught, false alarms and scams called safe. If any scam in the hidden set is called safe, it writes `backend/safe_verdict_off.flag`, which switches the "safe" verdict off.

Latest run (2026-11-29, `gemini-3.5-flash-lite`, thinking level `minimal`, about 2 to 3 seconds per check):

| Split | Scams called scam | Scams called safe | False alarms (safe called scam) | Not-sure cases |
| --- | --- | --- | --- | --- |
| Dev (60) | 33 of 33 | 0 | 0 of 18 | 8 not sure, 1 scam |
| Hidden (40) | 22 of 22 | 0 | 0 of 12 | 5 not sure, 1 scam |

The prompt was tuned on the dev split only. A message in which the speaker says it is a scam, fraud or suspicious can never be called safe: the rules add a flag for those words (English, Hinglish and Hindi), and a flag forces any safe answer down to not sure. These are small, team-written test sets, so treat them as a smoke test, not proof of real-world accuracy. The model service sometimes returns temporary overload errors; the app then says "I couldn't check this. Please ask someone you trust."

GitHub Actions runs the tests, a JavaScript syntax check, and `docker compose up --build` from a clean clone with no `.env`, then checks the main screen and the "key not set" responses.

## Project layout

```
backend/     FastAPI app: routes, rules.py, Gemini adapter, check pipeline, Flow token
frontend/    Plain HTML, CSS and JS PWA (no build step), served by the backend
content/     Every user-facing line (English, Hindi) and optional mp3s
tests/       Unit tests and cases.csv
eval.py      Runs cases.csv through the real pipeline
context/     Project docs used to build this with an AI coding agent
```

## Status and known gaps

This is a working prototype built for Round 2, not a finished product.

- The Wispr Flow streaming path follows the Flow API docs. The docs are unclear on whether each audio packet is raw PCM or a WAV file, so the app sends raw PCM by default and `?flowwav=1` in the URL switches to WAV. It has not been confirmed against a live key in this repository.
- Hindi lines and the Hindi and Hinglish test cases still need review by a native speaker.
- No mp3 recordings yet; fixed lines use browser text to speech, and Hindi voice quality depends on the voices installed on the phone.
- Only Hindi, English and Hinglish are supported. Other languages get a "please ask someone you trust" reply with no verdict.
- It does not read messages by itself and does not listen to calls.

## Built with

FastAPI, httpx, plain JavaScript, Wispr Flow (speech to text), Gemini (classification), Docker. Built with Claude Code using the Six-File Context method; the planning files are in `context/`.
