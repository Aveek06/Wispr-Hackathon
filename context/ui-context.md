# UI Context (redesign, 2026-11-29)

Built with the method of three design skills: ui-ux-pro-max (design-system search, UX rules), impeccable (mode,
direction, craft floor) and taste-skill (anti-slop principles). Tools used: the ui-ux-pro-max Python search,
and CI screenshots (Chrome is blocked on the dev PC). Source of truth is `frontend/style.css` (tokens in `:root`).

## Product and mode

- Product: a voice-first scam check for people aged 60+ in India, in Hindi or English, answering in one spoken sentence.
- Mode (impeccable): Operate. A person is mid-task and often frightened. Scanability, big targets and plain
  structure outrank expression; character lives in a few precise details.

## Hard limits (from the product spec, not negotiable)

- Text 24px or larger. Buttons 72px or taller. No menus, no login.
- Verdict screens are full-screen red `#C62828`, amber `#F9A825`, green `#2E7D32`.
- Speak is blue; emergency is red. Every word on screen comes from `content/*.json`.
- Every colour is a token. No `transition: all`; only transform and opacity animate; reduced motion respected.
- Every element id and `data-*` attribute used by `app.js` stays stable.

## Direction (impeccable's five lines)

- Product: see above.
- Character: calm, plain, steady.
- World: a warm home, the notepad beside the phone. Paper `#F6F2E9`, ink `#16202B`, one trusted blue.
- Moments: the Speak circle and listening ring; the verdict screen with its seal.
- Signature: chunky buttons that visibly sink when pressed (a bottom edge, 4px travel), and a shape-coded verdict
  seal (shield with cross, question mark or tick) so red and green are never the only cue.

## Tokens (see `:root`)

- Surfaces: `--paper`, `--surface`, `--ink`, `--ink-soft`, `--line`.
- Voice: `--voice #0B57A8`, `--voice-deep`, `--voice-tint`. Danger: `--alarm`, `--alarm-deep`.
- Verdicts: `--state-scam`, `--state-unsure`, `--state-safe`; text on them `--on-color` and `--on-amber`; veils for cards.
- Type: Khula (Latin and Devanagari in one family, SIL OFL, self-hosted in `frontend/fonts`, weights 400, 600, 800).
  Sizes 24 (floor), 26 body, 28 button, 30 lead, 40 headline. Unitless line height; taller for Devanagari.
- Shape: radius 20 cards, 18 buttons, circles for the mic. Spacing 4/8/12/16/20/24.

## Layout rules

- Thumb reach: content at the top, actions pinned to the bottom of the screen.
- One idea per screen. Home: wordmark and language chip, prompt, the Speak circle, emergency, paste and screenshot.
- Listening: a ring that grows with the voice (a pulsing ring when the level is unknown) and a Stop button.
- Result: seal and headline, reasons, one action card, then Say it again / Slower / Check another / Tell my family.
- Emergency: "Question n of 6" with a six-segment progress bar; options as full-width buttons.
- Column capped at 34rem and centred on wide screens.

## Verification

- `tools/screenshots.cjs` (GitHub Action "UI screenshots", branches named `ui-*`) renders 22 screens and writes
  `layout.json`: page height, scroll, buttons under 72px, text under 24px. At 390x844 every screen fits one screen
  except the emergency script card. A hand check on a real phone is still needed.

## Lessons

- Never put the current screen name in `data-screen` on `<body>`: the show/hide code selects every `[data-screen]`.
- Keep the root font size at the browser default so `rem` tokens mean what they say.
