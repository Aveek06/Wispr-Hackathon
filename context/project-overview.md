# ScamChecker

## Overview

ScamChecker is a voice-first web app (PWA) that helps older
people in India check a suspicious call or message and, if
money is lost, report it fast. Users are 60+, at home, often
alone, on an Android phone in Chrome. Many find typing hard,
some have hearing loss so they speak loudly, and they speak
Hindi (Punjabi, Bhojpuri or South Indian accents), Indian
English, and Hinglish, pausing mid-sentence.

Core rule: the AI only decides what is happening. Every word
users hear or read comes from text files our team wrote, shown
as large text and spoken together.

Hackathon: "India Runs on Voice" (Scaler x Wispr Flow), Round 2.
Track to confirm (everyday access / older users fits best).

The problem: a scared person on a call rarely stops to doubt
it, reads out the OTP, and the money is gone within minutes.
Per the pitch, India recorded over 12.7 lakh financial cyber
fraud complaints in the first six months of 2026 (government
data as reported in the press; verify before citing).

## Goals

1. A user can describe a suspicious call or message by voice
   and get a spoken and written verdict (scam, not sure, looks
   safe) within 10 seconds, with at most 2 reasons and one
   action.
2. Voice first: pasted text is only a backup path.
3. A scam is never called safe. If any scam is called safe on
   the hidden test set, the "safe" verdict is switched off.
4. A victim who already shared an OTP or sent money gets a
   ready-to-read 1930 helpline script via a six-question
   emergency flow, and never a promise that money comes back.
5. Works for 60+ users: text 24 px or larger, buttons 72 px or
   taller, no menus, no login, nothing stored.
6. Failure paths (noise, silence, misheard, unsupported
   language, speech or model outage) all end in a clear spoken
   instruction, never a dead end.

## Core User Flow

First launch: two huge buttons (हिन्दी, English) set the reply
language.

- S1 Home: blue "बोलिए / Speak", red "I already shared an OTP or
  sent money", small "Paste a message" link (opens a text box;
  pasted text skips S2 and S3). Says: "Press the big button and
  tell me what happened."
- S2 Listening: user speaks, e.g. "Koi bank se bol raha hai,
  mera card band ho jayega, SMS wala number maang raha hai."
  Mic-level bar and Stop. Ends on Stop, 4 s of silence, or 90 s.
- S3 Confirm: shows and says the transcript, then "Is this what
  you said?" Buttons: Yes, Say it again.
- S4 Result (within 10 s): full-screen red #C62828 (scam), amber
  #F9A825 (not sure), green #2E7D32 (looks safe). Shows and says
  a headline, at most 2 reasons, one action, e.g. "यह धोखा है। OTP
  किसी को न बताइए। फ़ोन काट दीजिए।" Buttons: Say it again, Slower,
  Check another, and after a scam, Tell my family (share sheet).
- S5 Triage (transcript under 8 words): says "Did they ask for
  money, an OTP, or a link or app?" Three buttons.
- S6 Emergency (red button): six skippable questions, answered
  by speaking or tapping: (1) what was given (OTP, money, both,
  app); (2) bank or app; (3) amount, e.g. "pachaas hazaar", read
  back to confirm; (4) when (just now, today, earlier); (5) a
  12-digit transaction number (spoken digits, exactly 12, read
  back in groups of 4); (6) scammer's number or UPI ID. Then a
  large card: "Say this when you call 1930: I am a victim of
  cyber fraud. [When] I [sent ₹X / gave an OTP] to [number or
  UPI ID]. Bank: [name]. Transaction number: [UTR]." Buttons:
  Call 1930, Read it to me, Send to my family.

## Failure Handling

- Noise or silence (transcript under 3 words): "I couldn't hear
  you well. Please move somewhere quiet and try again." Back to
  S2.
- Misheard (Say it again tapped): "Sorry. Please speak slowly,
  one sentence at a time." Back to S2. After 2 failures of
  either kind, show a text box.
- Accent: the confirm step catches errors; Flow gets a
  dictionary of scam words (OTP, UPI, KYC, AnyDesk, 1930).
- Mixed Hindi and English: transcript goes to the model as is.
- Unsupported language: "I don't understand this language yet.
  Please ask someone you trust." No verdict.
- Spoken link or number: "I can't check a spoken link or number
  properly. Please paste the message instead." Never show green.
- Speech service down or over 8 s: browser speech recognition,
  then the text box.
- Model fails or over 10 s: "I couldn't check this. Please ask
  someone you trust."

## Features

### Voice

- Speech to text via the Wispr Flow WebSocket API; language hint
  ["hi", "en"]
- Fixed lines are recorded mp3s; other lines use browser
  text-to-speech
- Every screen shows large text and speaks the same words

### Checking

- Rule checks (links, numbers, keywords) without opening links
- One LLM call that classifies only (verdict, scam type,
  evidence, confidence)
- Safety downgrades: safe becomes unsure on any flag, any
  evidence, or confidence below high

### Emergency and sharing

- Six-question emergency flow producing a 1930 script
- Call 1930, Read it to me, Send to my family (share sheet)

### Quality

- 80 to 100 test cases (English, Hindi, Hinglish): 60 dev, 40
  hidden; `eval.py` reports scams caught, false alarms, scams
  called safe

## Scope

### In Scope

- PWA frontend plus FastAPI backend, Android Chrome first
- Hindi and English reply language; Hindi, English and Hinglish
  input
- Screens S1 to S6, failure paths, rules, one-LLM check,
  emergency script, evaluation harness
- Screenshot upload (added 2026-11-29 at the user's request):
  Gemini transcribes the picture, then the text follows the
  pasted-message path. Image held in memory only, never stored;
  it is sent to the Gemini API to be read.
- 15 Indian scam types with 3 team-written phrases each
  (`scam_patterns.json`)

### Out of Scope

- Reading the user's messages automatically
- Listening to calls
- Opening or visiting links
- Login, accounts, menus, or storing any user data
- Promising or implying money will come back
- Languages other than Hindi, English and Hinglish (an
  unsupported language gets the "ask someone you trust" reply)
- Any user-facing wording generated by the AI

## Success Criteria

(Check against the Round 2 evaluation criteria once known.)

1. From S1, a user can speak a scam description, confirm it, and
   see and hear a verdict screen with a headline, at most 2
   reasons and one action, within 10 s.
2. Every user-visible and spoken string comes from the team's
   text files; the model output is only verdict, scam type,
   evidence and confidence.
3. `eval.py` reports 0 scams called safe on the 40 hidden
   cases; otherwise the safe verdict is off.
4. A safe result always adds "If money is involved, check with
   your bank." and never appears when a flag, evidence or
   non-high confidence exists, or for a spoken link or number.
5. Text inside a message that tries to instruct the model does
   not change the verdict.
6. The emergency flow produces the 1930 script with the 12-digit
   transaction number read back in groups of 4, and the app never
   states money will be returned.
7. Each failure path in "Failure Handling" behaves as written.
8. Nothing is persisted; no login or menus; text >= 24 px and
   buttons >= 72 px tall.
