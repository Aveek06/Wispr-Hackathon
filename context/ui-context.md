# UI Context

## Design Source

Spec-first, accessibility-first UI for users aged 60+. The exact
sizes and colours below come from the product prompt and take
priority. Hallmark (`.claude/skills/hallmark`) is used for
visual polish only (user's decision): typography, spacing,
surfaces and finish, plus its lint/audit pass. Its landing-page
habits (small labels, word limits per screen) must not override
the spec: result screens stay full-screen red/amber/green, text
24 px or larger, buttons 72 px or taller.

## Theme

Large, calm, high-contrast, one task per screen. Each result
screen is a full-screen colour (red, amber, green) so the
verdict is understood even without reading. No menus, no login,
no small controls. Every screen shows its text large and speaks
the same words.

## Colors

All components must use these as CSS custom properties; no
hardcoded hex values outside the token block.

| Role                      | CSS Variable        | Value                |
| ------------------------- | ------------------- | -------------------- |
| Scam result background    | `--state-scam`      | `#C62828`            |
| Not-sure result background| `--state-unsure`    | `#F9A825`            |
| Looks-safe background     | `--state-safe`      | `#2E7D32`            |
| Speak button              | `--accent-speak`    | blue (hex TBD)       |
| Emergency button          | `--accent-emergency`| red (reuse scam red) |
| Page background / text    | `--bg-base`, `--text-primary` | TBD, must meet WCAG AA on every state colour (amber needs dark text) |

## Typography

- Body text 24 px or larger; headlines larger.
- Hindi (Devanagari) and Latin text must both render well; font
  TBD (system font stack that supports Devanagari on Android is
  the safe default).

## Sizing and Touch

- Buttons 72 px tall or taller, full-width on phone.
- First-launch language buttons (हिन्दी, English) are huge.
- Mic-level bar and a visible Stop on S2.

## Component Library

None. Plain components in the PWA; no UI library unless the
Docker template provides one.

## Layout Patterns

- One screen per step (S1 to S6), single column, large gaps.
- Result: full-screen colour, headline, at most 2 reasons, one
  action, then buttons (Say it again, Slower, Check another,
  Tell my family after a scam).
- Emergency: one skippable question per screen, then a large
  card with the 1930 script and three buttons (Call 1930, Read it
  to me, Send to my family).
- Text box only as a fallback (after 2 failures) or via "Paste a
  message".

## Icons

Minimal: a microphone for Speak and the level bar; text labels
on every button (never icon-only).
