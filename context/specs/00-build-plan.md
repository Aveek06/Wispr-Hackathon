# Build Plan

Deadline: 30 Nov 2026, 11:59 pm (single submission). Order is
chosen so a working text-path demo exists early, voice is added
next, and everything runs with no keys.

Must-have for the demo: units 1 to 5, 7, 11. Differentiators
if time allows: 8, 9, 10. Unit 6 feeds the deck.

| # | Unit | Builds | Depends on |
|---|------|--------|------------|
| 1 | Repo and Docker skeleton | Git repo, `docker-compose.yml` (port 3000:3000), `Dockerfile`, FastAPI serving a placeholder S1, `.env.example`, `.gitignore`. Starts with no keys. | none |
| 2 | Content loader and shell | Load `content/en.json` / `hi.json`, first-launch language buttons, S1 home from content, one helper that shows and speaks (mp3 if present, else browser TTS). | 1 |
| 3 | Rules | `backend/rules.py` (links, numbers, shorteners, odd endings, brand mismatch, IP links, foreign prefix, keywords) with unit tests. | 1 |
| 4 | Check API | Gemini adapter (env config, temp 0, JSON only), prompt with `<message>` tags and `scam_patterns.json`, post-processing downgrades, `/api/check`, "key not set" path, tests. | 3 |
| 5 | Result and paste path | Text box ("Paste a message"), S4 full-screen result from codes (headline, 2 reasons, action, buttons), safe bank reminder. First end-to-end demo without voice. | 2, 4 |
| 6 | Eval harness | `eval.py` over `tests/cases.csv`: scams caught, false alarms, scams called safe; switch safe off if any hidden scam is called safe. Needs a Gemini key. | 4 |
| 7 | Voice path | `/api/flow-token`, mic capture to 16 kHz mono PCM in 1 s chunks, Flow WebSocket, S2 listening, S3 confirm, browser SpeechRecognition fallback, key-not-set message. Needs Flow key and docs. | 5 |
| 8 | Failure paths and triage | Noise/silence, misheard, 2-failure text box, unsupported language, spoken link/number, timeouts, S5 triage. | 7 |
| 9 | Emergency flow | S6 six skippable questions, amount and 12-digit read-back, 1930 script card, Call 1930, Read it to me, share sheet. | 5 |
| 10 | Polish and PWA | Hallmark visual polish within the spec, manifest and service worker, accessibility pass at 24 px / 72 px. | 5 |
| 11 | Submission | README, clean-clone test (`docker compose up`, no `.env`), public GitHub push, YouTube demo (3 min max), PDF deck as text, optional Render live link. | all done |

## Notes

- Each unit gets its own spec file in `context/specs/` just
  before it is built (`NN-name.md`), per the playbook.
- Code that is ours must reach about 300 lines or more; the app
  clears this easily. Keep `.claude/skills/hallmark` out of the
  repo (`.gitignore`) so it is not counted as our code.
- Wispr Flow credentials and docs are still needed for unit 7;
  units 1 to 6 do not need them.
