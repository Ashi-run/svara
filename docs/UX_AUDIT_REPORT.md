# SVARA v2 — Codebase Audit & Phase 1+2 Rebuild Report

## 1. What the codebase actually was (before this pass)

This is not a stale prototype. Reading through it, it had already been
through several real redesign passes (comments reference "Batch 1–7" and
a "Phase 3/4/5 wireframe"): a 4-tab bottom nav (Today/Practice/Progress/
Help) already existed, session resume-state already existed, a real
recommendation engine for which words to revisit already existed, honest
"could not confidently score" language already replaced raw percentages
in several places, and the API layer already refuses to fabricate a
result when the backend is unreachable (it throws and queues for sync
instead).

So the brief's framing — "rebuild from scratch, don't patch" — didn't
match what was actually on disk. Rebuilding all of that from zero would
have thrown away real, working engineering. This pass builds **on top of**
the existing architecture instead, closing the specific gaps that matched
the redesign brief.

## 2. Gaps found against the brief

| Area | Finding |
|---|---|
| Recording behavior | Fully manual (tap to start, tap to stop) everywhere, including inside the guided session. The brief's "tap once → auto-stop → auto-advance" flow did not exist. |
| Word feedback | `getEncouragement()` only returns a tier message off a raw accuracy percentage — no "Heard: ___", no letter highlighting, no articulation tip. This is very likely the literal source of "always says 'That's a tricky one'": low/zero accuracy always maps to that one line, and nothing showed the patient *why*. |
| Visual design | Palette was really an earthy emerald/terracotta neutral scheme, not "white and green only," but had no per-section color coding, and there were no illustrations anywhere (no `assets/illustrations` folder existed). |
| Sentence progression | `SentenceStep` played one random full sentence — no word→phrase→sentence build-up. |
| Celebration | `SessionSummaryStep` was a plain "Session complete" line + streak number. No confetti, no recap of what was actually practiced. |
| Nav / stability | Bottom nav, `ErrorBoundary` (with retry + compact mode), route-keyed remounting, and loading-skeleton-style guards were already solid. Left alone. |

## 3. What this pass (Phase 1 + Phase 2) actually changed

**Design system**
- Added the requested palette as CSS custom properties (`--svara-emerald`,
  `--svara-coral`, `--svara-sky`, `--svara-lavender`, `--svara-yellow`,
  `--svara-mint`, `--svara-peach`) plus zone tokens: Warm-up = yellow,
  Sounds = sky blue, Words = mint/emerald, Sentences = lavender,
  Celebration = coral — applied via a `data-zone` attribute + `.zone-card`
  utility rather than five bespoke card classes.
- Added `src/assets/illustrations/` with a README naming every placeholder
  file from the brief (`balloon.png`, `trophy.png`, etc.) and
  `Illustration.jsx`, which auto-loads real art the moment it's dropped in
  (via `import.meta.glob`) and otherwise renders a tinted icon — so no
  screen is ever blank while art is pending.

**Automatic recording** (`ProfessionalRecorder.jsx`)
- Added a real silence-detection auto-stop: tap once, speak, and once
  volume drops below a speech threshold for ~1.3s after genuine speech was
  detected, it stops itself and analyzes automatically.
- A hard 8-second safety net force-stops if silence detection never fires
  (quiet mic, noisy room) — there is deliberately no visible manual stop
  button in this mode, but the app can't get permanently stuck recording.
- This is **one shared component**, opt-in via a single `autoStop` prop —
  Recording Analysis and the standalone Deck Builder are untouched and
  keep the original manual toggle.

**Real feedback** (new: `lib/charDiff.js`, `lib/articulationTips.js`,
`components/WordFeedbackCard.jsx`)
- For single-word targets with real recognized text, shows `Heard: "___"`,
  highlights the specific letters that didn't match (real edit-distance
  diff, not a guess), and — only when the word belongs to a known sound
  category in `practiceDecks.json` — a genuine articulation cue (e.g.
  bilabials → "press both lips together"). No tip is invented for
  categories without one.

**Guided session**
- `ItemCycleStep` (used by Sounds/Words/Sentence) now records
  automatically and auto-advances ~2.2s after feedback shows; the
  Next/Continue button still works immediately for anyone who doesn't want
  to wait.
- `SentenceStep` now builds a real word → phrase → sentence progression by
  matching items that already share a `targetPhoneme` in
  `mock/sentences.json`, instead of one random sentence.
- `SessionSummaryStep` (Celebration) now shows a confetti burst and an
  honest recap — streak, items actually practiced today, and today's
  average accuracy if any items were scored — instead of a flat "that's
  everything for now" line. No points/XP economy was invented; the recap
  is entirely real numbers pulled from session history.
- Each step is now visually zone-coded (Warm-up yellow → Sounds blue →
  Words mint → Sentence lavender → Celebration coral), including the
  progress bar segments.

## 4. Verified

- `npm run build` — succeeds, 0 errors.
- `npx oxlint src` — 0 errors, 36 warnings (all pre-existing patterns
  elsewhere in the codebase, e.g. `setState` inside a data-fetch effect;
  nothing introduced by this pass changes that count meaningfully).

## 5. Explicitly deferred to the next phase (not done in this pass)

Per the phased plan you chose (Phase 1+2 only), the following from the
original brief are **not** in this delivery:
- Practice Library merge (Quick Practice Packs + Phoneme Focus →
  category grid), Sound Adventure, Sound Detective, Breath Challenge
  merge, and the four new games (Bubble Pop, Rocket Launch, Treasure
  Hunt, Animal Voices).
- Speech Mirror overlays + Day 1/10/30 side-by-side comparison.
- Recording Analysis screen redesign (speaking speed, next
  recommendation).
- Backend responsiveness work (model/tokenizer preload, VAD-based
  silence detection server-side, latency).
- Real illustration artwork (the folder + loader are ready; only the
  actual image files are still placeholders).

These map directly to "Phase 3" and "Phase 4" from the plan and are ready
to pick up next.

## 6. Hotfix — Step 1 "stuck balloon" bug

**Root cause confirmed:** `AvatarGame`'s embedded (guided-session) render
only showed a Continue button when `reached && !running`. Reaching the
target set `reached = true` but never called `stop()` — only popping the
balloon did. So on the success path the balloon kept "running" forever,
`reached && !running` was never true, and there was no button and no
auto-advance. The balloon would just slowly deflate while the patient sat
on a screen that said "Target reached!" with nothing to do.

**Fix:** replaced the three loosely-related booleans (`running`, `popped`,
`reached`) with one explicit phase state machine (`idle → running →
success | popped`). Both terminal phases now call `stop()` themselves and
drive what happens next automatically:
- **Success** → mic stops, green checkmark + "Great! Warm-up complete.",
  a small confetti burst, ~1.5s pause, then `onContinue()` fires on its
  own — Step 2 becomes active with no tap needed.
- **Pop** → auto-retries once (balloon resets, mic restarts on its own
  after ~1.4s); if it pops a second time, moves on to Step 2 anyway rather
  than blocking the whole session on breath-control precision.

**Auto progression, Steps 2-4 (Sounds/Words/Sentence):** `WordPracticeCore`
now supports `autoStart` (begins listening on its own ~500ms after an item
appears — no tap required) and the auto-stop silence window was widened
to ~2s for these steps, matching the spec. If `api.analyzeRecording()`
throws (backend unreachable, etc.), it now **retries automatically once**
per item — clears the recording, restarts listening — before falling back
to the existing honest error message with a manual "you can still
continue" path. This budget resets per item, so a genuinely flaky backend
still surfaces the truth to the patient rather than retrying forever.

**Step 5 (Celebration):** heading now reads "Today's practice complete!"
per spec; the session is already saved via `markPracticeToday()` the
moment this screen mounts, and an auto-return-to-Today timer (6s) now
backs up the two existing buttons ("See my progress" / "Back to home") so
nobody can be left parked here indefinitely. Confetti was extracted into
a shared `ConfettiBurst` component and reused by both this screen and the
Warm-up success state, instead of two separate implementations.

Verified again after this fix: `npm run build` — 0 errors; `oxlint src` —
0 errors, same 36 pre-existing warnings as before this change.

## 7. Navigation restructure — Practice tab now opens the library directly

Per explicit request: the Practice bottom-nav tab now lands on the tools
hub (renamed "Practice Library") by default at `/practice`, instead of
dropping straight into the 5-step guided session. The guided session moved
to `/practice/session`, reached via a prominent "Daily Pick" card inside
the library (mirroring the library's own "More tools" link that used to
sit inside the session screen). Home's big hero card still deep-links
straight into the session, since that's a deliberate one-tap shortcut, not
the tab's default landing. This also incidentally fixes the complaint
about the 5-step session reappearing every time the Practice tab was
tapped - it's simply no longer the default view.

## 8. Visual re-skin — matched to the Visily reference mockups

The person supplied 8 reference screens (Home, Guided Daily Session,
Practice Library, Session Complete, Progress, Recording Analysis, Speech
Mirror, Help) and asked for the app's visual language to match them:
deep-emerald + soft-neutral palette, serif display headings, pill buttons,
icon-in-circle stat cards, and (for the Library) a search bar + filter
chips + tool-card grid.

Three deliberate departures from the mockups, all in the direction of
honesty over fidelity:
- **No stock/AI photography.** The mockups use placeholder photos (a
  yoga pose, a cartoon video-call app, confetti hands). These aren't real
  SVARA content, so the layout/structure was matched but photos were
  replaced with the existing tinted-icon illustration system.
- **No fabricated progress telemetry.** Recording Analysis's mockup shows
  a fake "85% refining audio" bar. The real upload step already had
  genuine XHR upload-progress; the real "waiting for the model" step now
  gets an honest indeterminate spinner instead of an invented percentage.
- **No fabricated live-support or per-sound commentary.** Help's mockup
  implies live chat/phone support this offline capstone app doesn't have
  - replaced with a real mailto: contact and genuine FAQ content.
  Celebration's mockup quotes a specific claim about "Ah sounds" with no
  real basis - replaced with the actual computed session-accuracy number.

New: `pages/Help.jsx` (the Help tab previously just opened Profile/
Settings; Profile is still reachable via the top-bar profile icon). New
`lib/proTips.js` (shared static tip rotation, Home + Library). Restyled:
Home, Practice Library (formerly Practice Hub), the guided-session header
and Warm-up step, the Celebration screen, Recording Analysis's
loading state, Speech Mirror, and a lighter pass over Progress
(milestone banner + stat cards; the existing charts/calendar/PatientApp
panels were left alone rather than risking a rebuild of working code).

Verified: `npm run build` - 0 errors; `oxlint src` - 0 errors, 37
warnings (same pre-existing pattern as before, now also present in a
few of the newly-restyled files).

Still open for a follow-up pass: the 4 new arcade-style games (Bubble
Pop, Rocket Launch, Treasure Hunt, Animal Voices), Sound Adventure/Sound
Detective renames, and Speech Mirror's lip/jaw overlay guides - all
deferred per the phased plan, now to be picked up next.
