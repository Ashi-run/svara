# Changes made for Saturday's demo

## 1. HTTPS for mic access
- `VITE_API_URL` was **already** env-configurable in `frontend/src/lib/api.js`
  — no change needed there.
- **Real bug fixed:** `backend/app/main.py`'s CORS config was hardcoded to
  `localhost` origins only. Loaded from an ngrok URL on the phone, every
  request would have been silently blocked by CORS — no error the user
  could see, just requests that never complete. Added a regex allowing
  `*.ngrok-free.app` / `*.ngrok.io` / `*.ngrok.app`, plus a
  `CORS_EXTRA_ORIGINS` env var for anything else.
- **Real bug fixed:** `frontend/vite.config.js` had no `server.host` /
  `allowedHosts` config. Vite 5+ rejects requests whose `Host` header isn't
  an explicitly allowed name by default — an ngrok URL always trips this,
  producing a "Blocked request" error page. Added `host: true` and
  `allowedHosts: true` for both `server` (dev) and `preview` (prod build).
- See `docs/DEMO_SETUP.md` for the actual ngrok commands — **I could not run
  ngrok or verify a live tunnel myself**, my sandbox's network is restricted
  to a small domain allowlist that doesn't include ngrok.

## 2. Backend model → CTranslate2
- **Honest finding:** the merged + CT2 int8 checkpoint was not in the
  uploaded zip — no export notebook, no `model.bin`, and the existing LoRA
  adapter folder (`results/adapters/personal_lora_v3/`) itself had no
  weight files. I didn't fabricate a path to a file that doesn't exist.
- Added a real `CT2_MODEL_DIR`-driven loading path to `backend/app/model.py`
  using `faster-whisper` (the standard wrapper for a ctranslate2-exported
  Whisper model — raw `ctranslate2` alone doesn't do feature extraction or
  chunking). New `CT2ModelBundle` class implements the same
  `transcribe`/`transcribe_long` interface as the existing PyTorch bundle,
  so `main.py` needed zero changes.
- Auto-detects the checkpoint under `results/ct2/`, `results/ct2_int8/`,
  `results/whisper_ct2_int8/`, `results/adapters/ct2/`,
  `results/adapters/merged_ct2_int8/`, or `results/personal/ct2/` — drop
  your export into any of those and it's picked up with no env var. Falls
  back cleanly to the original transformers+peft path if unset or the load
  fails, with the real reason surfaced in `/health`'s `error` field and the
  startup log — never a silent wrong-model demo.
- Added `faster-whisper>=1.0` to `requirements.txt`.
- **Untested against a real checkpoint** — there wasn't one here to test
  against. Test this yourself before Saturday once you've added your file;
  `docs/DEMO_SETUP.md` has the exact check (`/health`'s `"engine"` field).

## 3. PWA
- `frontend/public/manifest.json` — name, icons, `display: "standalone"`,
  theme colors matching the app.
- `frontend/public/service-worker.js` — deliberately minimal: satisfies
  Chrome/Android's installability requirement, but does **not** cache API
  calls or aggressively precache the app shell. Two reasons: (1) you're
  still iterating on the frontend right up to Saturday, and a caching SW
  that goes stale is a classic "why is my phone showing old code" demo
  bug; (2) a cached transcription result would be actively wrong.
- Icons: **used your actual logo** (`public/favicon.svg`), not an invented
  mark. It didn't rasterize cleanly with the tools available in my sandbox
  at first (the SVG uses `color(display-p3 ...)` fills that a headless
  renderer choked on, rendering solid black) — stripped that and re-rendered
  correctly, then composited onto your app's background color for
  `icons/icon-192.png`, `icon-512.png`, `icon-512-maskable.png`, and
  `apple-touch-icon.png`.
- Registered in `main.jsx` (gated on `import.meta.env.PROD`, so it only
  activates on a production build — see `docs/DEMO_SETUP.md` for why that
  matters for how you serve it Saturday) and linked in `index.html`
  (manifest link, theme-color, apple-specific meta tags for iOS standalone
  mode, `viewport-fit=cover`).

## 4. Mobile-responsive audit
- Viewport meta tag was already correct; added `viewport-fit=cover` for
  notch/safe-area handling.
- Checked all ten named views plus the four games for hardcoded pixel
  widths and overflow risks — found none; this codebase was already using
  `max-width`-bounded shells (480/520px) with `overflow-x: auto` on
  horizontally-scrolling rows.
- **Found and fixed 3 real touch targets under the 44px minimum:**
  `.top-nav-btn` and `.emoji-btn` were 40px, `.sync-now-btn` was 32px — all
  bumped to 44px in `index.css`.
- Did not find or fix anything else — I'm not claiming a from-scratch
  redesign was needed; the app was already in solid shape on mobile
  fundamentals (see the earlier `docs/UX_AUDIT_REPORT.md`, from a prior
  pass on this codebase).

## 5. Loading/error states for ASR calls
- `fetchWithTimeout` (real 25s/90s deadlines, honest timeout messages) and
  auto-retry-once logic in `WordPracticeCore.jsx` already existed — not new.
- **Added:** a shared `frontend/src/components/AsrStatus.jsx` (spinner +
  friendly error + Retry button) and CSS spinner animation, so "analyzing"
  is now visibly happening (not just a static line of text) everywhere a
  recording gets sent to the backend: `WordPracticeCore` (covers guided
  session + Animal Voices), `BubblePop`, `TreasureHunt`, `SpeedChallenge`,
  `MinimalPairTrainer`, `PhonemeReview`.
- **Real bug fixed:** `SpeedChallenge.jsx` and `MinimalPairTrainer.jsx`
  were silently converting a genuine network/timeout failure into a fake
  "wrong answer" result (`.catch(() => setResult({correct: false, ...}))`).
  Over a real tunnel connection with real latency and occasional drops,
  that would have looked exactly like a scoring bug during the panel demo
  ("why did it mark that wrong, she said it perfectly"). Both now track
  network failures separately from actual ASR results, with their own
  message and a manual retry that re-records rather than silently
  miscounting the attempt.
- `RocketLaunch.jsx` needed no changes — it's pure client-side mic-volume
  analysis with no backend call.

## 6. Real-phone sanity test — I could not do this
I have no physical phone and no way to keep a public HTTPS tunnel alive
from this sandbox (network access here is restricted to a small package-registry
allowlist). This is the one item on your list that has to happen on your
end. `docs/DEMO_SETUP.md` has the exact steps and a pre-demo checklist.

## Verified in this sandbox
- `npm run build` — succeeds, 0 errors (chunk-size warning only, pre-existing).
- `npx oxlint` on every file I touched — 0 warnings, 0 errors.
- `python3 -c "import ast; ast.parse(...)"` on both backend files — valid syntax.
- **Not verified:** actual model inference (no GPU/weights in this
  sandbox), the CT2 path against a real checkpoint, or anything requiring
  a running server + real network request.
