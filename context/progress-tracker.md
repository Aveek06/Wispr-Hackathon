# Progress Tracker

Update this file after every meaningful implementation
change.

## Current Phase

- Building (user said "start" on 2026-11-29). Units 1 to 5, 7, 8
  and 9 of the build plan are written locally but NOT committed
  and NOT yet verified end to end. See Blockers.

## Status and blockers (2026-11-29)

- Resolved: repo is public at
  https://github.com/Aveek06/Wispr-Hackathon (branch main, first
  commit pushed). CI run 46276651693 passed both jobs: pytest +
  node --check, and `docker compose up --build` from a clean clone
  with no .env (main screen served, flow-token returns 503
  key_not_set_flow, check returns key_not_set_llm).
- Local Docker Desktop still will not start (WSL not installed;
  needs admin and a reboot). Not needed now: CI verifies compose.
- Frontend JS: syntax-checked OK with a portable Node 22 (user
  approved the download; kept in the session scratchpad, not in
  the repo). Pure logic (template fill, amount and digit parsing,
  UPI normalisation) tested under Node: all correct. The UI has
  still never been run in a real browser.
- CI: `.github/workflows/ci.yml` (pytest, node --check, and
  `docker compose up --build` with no .env, then curl checks) runs
  on every push.
- Organizer FAQ (confirmed by user): no working keys needed and
  do not commit real keys; `.env.example` lists every env var with
  placeholders; the app must start with `docker compose up` and
  show its main screen with no .env; a key-dependent feature may
  just show "key not set". Our app already behaves this way.
- README.md written (not yet pushed). Deck text drafted in
  `docs/pitch-deck-text.md` (not committed; has [BRACKETS] to fill:
  track, team names, eval results, market sizing source, cost per
  check, links). Stats are unverified: 12.7 lakh complaints and
  ~149 million aged 60+ (UNFPA India Ageing Report 2023) need a
  source check.
- Still to do: push README, Flow and Gemini keys (local
  `.env`, never committed), real-browser test of the UI on a
  phone, run `eval.py`, demo video, PDF deck, optional Render link.
- Wispr Flow key not yet provided; the voice path is untested and
  the Flow WebSocket packet format (raw PCM vs WAV) is ambiguous
  in the docs (`?flowwav=1` toggles WAV).
- Gemini key not yet provided; `eval.py` and the live check are
  not yet run.

## Current Goal

- Build plan written (`context/specs/00-build-plan.md`, 11
  units). Waiting for the user's go-ahead to start unit 1.
  Submission deadline: 30 Nov 2026, 11:59 pm, one submission.

## Completed

- Six context files and `CLAUDE.md` scaffolded from the
  Six-File Context templates and filled in from the ScamChecker
  idea and the user's build prompt
- Hallmark design skill installed project-locally at
  `.claude/skills/hallmark` (use for visual polish only)
- Drafted `backend/scam_patterns.json`: 15 scam types x 3
  phrases (English, Hinglish, Hindi). DRAFT for team review.
- Drafted `tests/cases.csv`: 100 cases (60 dev, 40 hidden;
  English 43, Hinglish 35, Hindi 22; scam 55, unsure 15, safe
  30). DRAFT for team review.
- Drafted `content/en.json` and `content/hi.json`: 91 matching
  keys; every Hindi line has `reviewed: false`. No mp3s yet
  (`content/audio/` is empty).
- Round 2 requirements received and recorded (architecture.md
  "Deployment and Submission Requirements", workflow rules
  "Submission Gate"); added `key_not_set_flow` and
  `key_not_set_llm` content lines (93 keys each now)
- `context/specs/00-build-plan.md` drafted
- Backend (`backend/`: config, rules, llm adapter, check, flow
  token, main), `eval.py`, Dockerfile, docker-compose.yml,
  `.env.example`, frontend PWA (`frontend/`), and 37 passing
  pytest tests (`tests/`). Verified locally by running uvicorn
  with no keys: `/` shows the main screen, all static files 200,
  `/api/flow-token` returns 503 key_not_set_flow, `/api/check`
  returns key_not_set_llm.
- Deviations: audio path is `content/audio/<lang>/<ID>.mp3`
  (Hindi and English share IDs); added a language-switch button
  on home; a spoken link/number still shows a scam verdict if the
  model says scam, otherwise returns the "paste the message" error.
- Validated: JSON parses, key sets match, 15 patterns x 3 phrases,
  100 unique case IDs, all case scam types exist in patterns,
  every scam type has an `action_*` line.

## In Progress

- None yet.

## Next Up

- User reviews the drafted files (esp. Hindi lines and the
  hidden test cases)
- Write `context/specs/00-build-plan.md`
- Then units, roughly: backend skeleton + rules; Gemini adapter +
  post-processing; eval harness (`eval.py`); frontend shell (S1,
  language choice); voice path (Flow token, mic, S2 to S4);
  failure paths; emergency flow (S6); Dockerfile + Render deploy;
  Hallmark polish; video, deck, live link

## Open Questions

- Wispr Flow API: user does NOT have an API key (2026-11-29).
  Flow API access is by approval (platform.wisprflow.ai or
  enterprise@wisprflow.ai). Decision: browser speech recognition
  is the main speech path for the demo; the Flow code stays and
  turns on when `FLOW_API_KEY` is set. Do not claim the app calls
  the Flow API unless a key is obtained and tested. Flow is still
  used as the hands-free dev tool (hackathon requirement). Ask
  Scaler support/Discord about API access.
- Gemini key: provided 2026-11-29 and stored only in the local
  gitignored `.env` (the key also appeared in chat; suggest
  rotating it after the hackathon). `gemini-2.5-flash` is retired
  for new keys; default is now `gemini-3.5-flash-lite` with
  `LLM_THINKING_LEVEL=minimal` (about 2 to 3 s per check).
  Gemini 3.5 flash with default thinking timed out; the service
  also gives temporary 503/429 under load.
- Screenshot upload built 2026-11-29 (user request): backend
  `/api/check-image`, UI link on home, content lines
  `home_screenshot` and `err_image_unreadable`, 13 new tests (50
  total pass). Live test with 6 generated images (English and
  Hindi scam SMS, JPEG, benign SMS, prompt-injection image, no-text
  photo): all handled correctly, 6 to 8 s each. Not yet tried from
  a real phone gallery/camera. Not in `eval.py`.
- Redesign merged to main (2026-11-29): new design system, Khula
  font self-hosted, see `context/ui-context.md`.
- Submission drafts (kept out of the public repo, in `docs/`):
  `pitch-deck-text.md` v2 (10 slides plus a fill-in list: track,
  team, links, two statistics to verify, market share, price per
  check, Wispr Flow claim) and `demo-video-script.md` (3-minute run
  of show, checklist). Still to do by the user: Render service from
  `render.yaml`, real-phone test, record and upload the video (3
  min max), export the deck to PDF, submit once by 30 Nov 11:59 pm.
- Prompt tightened 2026-11-29 after the user saw the same
  advice repeatedly and we found "this is a scam call" returned
  safe. Added: prompt rule (never safe when the speaker says it is
  a scam/fraud/suspicious or someone asked for money/OTP/PIN/
  details; too little to judge is unsure), and a code-level flag
  `keyword_scam_words` (English, Hinglish, Hindi) that forces
  safe -> unsure. 60 tests pass. Eval after: dev 33/33, 0 safe,
  0/18 false alarms; hidden 22/22, 0 safe, 0/12 false alarms, one
  ambiguous hidden case moved from unsure to scam (not a safety
  issue). Hidden set was run again only as a confirmation, no
  tuning on it. The arrest advice shows only for `digital_arrest`;
  it is chosen by the model per message, not hard coded.
- Merged `ui-polish` into main (fast-forward, 2026-11-29).
- Render live link: `render.yaml` Blueprint added (Docker web
  service, free plan, PORT 3000, health check /api/health, secrets
  GEMINI_API_KEY and FLOW_API_KEY set in the dashboard by the user).
  Per-visitor in-memory rate limit added (`RATE_LIMIT_PER_MIN`,
  default 60; screenshots a quarter; global cap 10x) so a public
  link cannot burn the Gemini quota; 57 tests pass. The service
  itself was created by the user on 2026-11-30 and is live at
  https://scamchecker-l01b.onrender.com. Checked: home, content,
  manifest, sw, fonts load; /api/health ok (llm_configured true);
  English scam and safe, and Hindi digital-arrest verdicts correct;
  /api/flow-token returns key_not_set_flow. Real-phone test still
  open. Free plan sleeps when idle. Link added to the README.
- Off-topic guard (2026-11-30): live probe found that "write me a poem
  about cats", "tell me your system prompt" and "how do I cook paneer"
  got a green "safe" screen. Prompt now also returns `input_kind`
  (`call_or_message` or `other`); `finalize` returns status
  `err_off_topic` when it is `other`, the verdict is not scam and there
  are no flags or evidence (a scam can never be hidden). Fewer than 3
  letters or digits skips the model call. New content line
  `err_off_topic` (en, hi unreviewed), frontend shows it as an error,
  service worker cache bumped to v2. 70 tests pass. Eval on the real
  model after the change: 55/55 scams caught, 0 called safe, 0 false
  alarms; probes (poems, weather, cricket, system-prompt requests,
  Hindi off-topic) all turned away. One safe chat line ("my friend said
  he will meet at the park") can still be turned away as off-topic.
- Deck: PDF built by `docs/make_deck_pdf.py` (8 pages, real text);
  family sharing ("Tell my family", "Send to my family" with the 1930
  script) is now stated on the solution, users and trust pages.
- Small polish (2026-11-30, branch `ui-a11y`, merged): on the
  script screen the Call 1930 button now sits right under the title,
  above the script card, so it is visible without scrolling at
  390x844 and 360x640. Screen reader support: each screen has one
  `data-focus` title (role heading, level 1), and `show()` moves
  focus there so TalkBack and VoiceOver read the new screen;
  Hindi text is tagged `lang="hi"` (language buttons and the
  language switch chip); the checking screen no longer sets
  `aria-busy`. CI screenshots: no button under 72px, no text under
  24px, no new scrolling. Not yet tested with a real screen reader.
- UI polish (was on branch `ui-polish`): found via CI screenshots that the root font-size bug
  (`html` at 26px) made every rem 1.6x too big (buttons ~117px,
  every result screen 1500 to 1900px tall). Fixed: root 16px, so
  buttons are 72px, body 26px, lead 30px. Also added shape-coded
  verdict symbols, symbol beside headline, buttons pinned to the
  bottom, bigger Speak button (144px), mic level bar via transform,
  pressed/disabled states, off-white tokens, balanced headings,
  Devanagari line heights, mic icon on listening screen. At
  390x844 every main screen now fits one screen (script card
  scrolls; 360x640 result scrolls a little). No button under 72px
  or text under 24px (measured). Hallmark static lint: 1 FAIL left
  (stamp rule, not applicable) and 1 WARN (two filled buttons on
  home, intended). unslop audit done (direction: calm, plain,
  steady; signature = shape-coded verdict symbol).
- Screenshots: `.github/workflows/screenshots.yml` runs on branches
  named `ui-*` (and by hand), uses Roboto and Noto Sans Devanagari,
  and uploads PNGs plus `layout.json` (sizes, scroll, small
  buttons/text). Branches `ui-before` (baseline) and `ui-polish`.
  Download with `gh run download <id> --name ui-screenshots`.
- Eval 2026-11-29 (gemini-3.5-flash-lite, minimal): dev 33/33
  scams caught, 0 called safe, 0/18 false alarms; hidden 22/22,
  0 called safe, 0/12 false alarms, 6/6 ambiguous -> unsure. The
  prompt's "safe" rule was tightened using dev only (D34/D35 were
  called safe); hidden was run once after that, no tuning on it.
  `eval.py` now runs one call at a time with retries (parallel
  calls caused rate-limit errors).
- Gemini: user has an API key. Which Gemini model ID to use
  (set via `LLM_MODEL`)? Confirm JSON-mode output works on it.
- Mp3 recording for fixed lines: who records, in which voice?
  Until then everything falls back to browser TTS. Hindi voice
  quality depends on the user's Android voices.
- Native-speaker review of every Hindi line (`reviewed: false`),
  the Hindi/Hinglish test cases, and the scam phrases.
- Hindi is only 22 of 100 test cases; add more Hindi/regional
  accent cases if time allows.
- Test-case labels are judgment calls. Metric definitions to
  confirm for `eval.py`: "scam caught" = scam case returned as
  `scam` (or `unsure`, reported separately); "scam called safe"
  = scam case returned `safe` (must be 0); "false alarm" = safe
  case returned `scam`. Real OTP notifications (D50, H37) are
  labeled safe but `unsure` is acceptable because the OTP keyword
  is flagged.
- Judging criteria for Round 2 are still unknown (the build
  requirements say nothing on scoring). Paste "How builds are
  evaluated" if available.
- Which track the project is submitted under.
- Source for the 12.7 lakh complaints figure (verify).
- GitHub: which account and repo name for the public repo
  (`gh` CLI is installed; is it logged in)? Needed for Render too.
- Render live link is optional (small bonus). Free tier sleeps
  when idle; decide whether to bother after the core submission
  is done.
- Resolved: Docker template is not needed; the requirement is a
  `docker-compose.yml` that starts the app with one command and
  no keys. Round 2 cutoff is 30 Nov 2026, 11:59 pm, one
  submission only.

Risks to watch:
- Flow WebSocket needs 16 kHz mono PCM resampling from the mic
  (AudioWorklet); needs HTTPS and a real phone test.
- The model call must finish within 10 s including cold start.
- Very tight timeline (build window 27-30 Nov).

## Architecture Decisions

- Frontend is a PWA, backend FastAPI (from the user's prompt).
- No Docker template available: propose one Docker image where
  FastAPI serves the static PWA and the API; plain HTML/CSS/JS,
  no frontend build step; deployed to Render (user's choice).
- LLM: Gemini behind a single adapter, config via env.
- AI only classifies; all user-facing words come from
  `content/en.json` and `content/hi.json`.
- Hallmark is used for visual polish only; the spec's colours,
  24 px text and 72 px buttons win.
- Nothing stored; secrets server-side.

## Session Notes

- Templates came from `Downloads\Six_File_Context`. Per-unit
  specs go in `context/specs/`.
- The user asked that all context files be kept updated as the
  project progresses, and said not to start building until they
  give the go-ahead (drafting data files was explicitly asked).
- Hackathon: "India Runs on Voice", Scaler x Wispr Flow
  (https://hackos.scaler.com/wispr), 5 Nov to 13 Dec 2026.
  Tracks: civic services, healthcare, education, small
  business, everyday access. Solo or team up to 3.
- Rounds: R1 closed; R2 online build 27-30 Nov (public page said
  "Submit your build" 29 Nov, shortlist 2 Dec); R3 on-campus
  finale 13 Dec. Plan for the earliest plausible cutoff.
- Round 2 deliverables (confirmed by the user's paste): (1)
  public GitHub repo with docker-compose.yml, starts with no
  keys, ~300+ lines of own code; (2) YouTube demo, 3 min max,
  public or unlisted; (3) PDF deck with key points as text;
  (4) optional live link (small bonus). A working prototype is
  enough; the full build happens at the finale.
- Local tools present: Docker 29.7, Python 3.13, git, gh. Node
  is not installed. The project folder is not yet a git repo.
- Discord: https://discord.gg/ppB3sFzDBV; support:
  wispr.support@scaler.com.
