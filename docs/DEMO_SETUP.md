# Saturday demo setup — HTTPS tunnel, PWA install, phone test

This covers the parts I can't do from my sandbox: running ngrok, and
testing on your actual phone. Everything else (CORS fix, env-configurable
API URL, PWA files, loading/error states, touch-target fixes) is already
done in this codebase — see `CHANGES.md` for the full list.

## Why both frontend AND backend need HTTPS

Mic access (`getUserMedia`) is blocked by the browser unless the **page
itself** (the frontend) is loaded over HTTPS or `localhost` — that's a
property of the page's origin, not of where it sends requests. So tunneling
only the backend is not enough on its own: the phone still loads the
frontend over plain HTTP (or your LAN IP), mic access gets blocked, and
you're stuck before you even get to the model.

You need two HTTPS tunnels: one to the backend (port 8000), one to
whatever serves the frontend. Both ngrok URLs are `https://` by default,
which is what makes this work.

## Step by step

**1. Install ngrok and sign in** (free tier is fine): https://ngrok.com/download
   — you'll need a free account + authtoken (`ngrok config add-authtoken <token>`)
   the first time.

**2. Start the backend:**
```bash
cd backend
pip install -r requirements.txt --break-system-packages
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

**3. Tunnel the backend, in a second terminal:**
```bash
ngrok http 8000
```
Copy the `https://XXXX.ngrok-free.app` URL it prints — call this
`BACKEND_URL`.

**4. Point the frontend at it:**
```bash
cd frontend
echo "VITE_API_URL=https://XXXX.ngrok-free.app" > .env.local
npm install
npm run build && npm run preview -- --host
```
Use `npm run preview` (serves the production build), not `npm run dev` —
it's what the service worker registration is gated on (`import.meta.env.PROD`),
and it's closer to what you'll actually be demoing.

**5. Tunnel the frontend, in a third terminal:**
```bash
ngrok http 4173
```
(4173 is Vite preview's default port — check the terminal output from step 4
in case it picked a different one.) Copy this `https://YYYY.ngrok-free.app`
URL — this is what you load **on the phone**.

**6. On the phone:** open `https://YYYY.ngrok-free.app` in Chrome (Android)
or Safari (iOS). Ngrok's free tier shows a one-time "visit site" warning
page on first load — tap through it.

## Add to Home Screen

- **Android/Chrome:** menu (⋮) → "Add to Home screen" / "Install app". You
  should see your actual logo as the icon, not a screenshot-thumbnail.
- **iOS/Safari:** Share icon → "Add to Home Screen". Same icon should appear.

Then launch from the home screen icon, not the browser tab — that's what
actually gives you the standalone, no-address-bar look for the panel.

## Before you walk into the room

- [ ] Both ngrok tunnels are still running and haven't hit the free-tier
      session limit (free ngrok tunnels can expire after ~2 hours or on
      laptop sleep — restart them shortly before the demo, not the night
      before, and re-check `.env.local` still has the current backend URL
      since a restarted tunnel gets a **new** URL each time on the free tier).
- [ ] `/health` on the backend URL reports `"model": true, "ready": true`
      (open `BACKEND_URL/health` directly in a browser to check).
- [ ] Mic permission prompt actually appears on first recording attempt on
      the phone — if it doesn't prompt at all, the page likely isn't
      actually on HTTPS (check the address bar for the padlock).
- [ ] One full loop on the phone: load app → grant mic → play each game
      once → generate one clinician report. See `CHANGES.md`'s "what I
      could not do" section — I could not run this loop myself.

## CT2 model checkpoint

Once you drop your exported CTranslate2 checkpoint into
`results/ct2/` (or `results/ct2_int8/`, `results/whisper_ct2_int8/`,
`results/adapters/ct2/`, `results/adapters/merged_ct2_int8/`, or
`results/personal/ct2/` — any of these auto-detect, see `model.py`), the
backend picks it up automatically on next startup, no env var needed. If
you named it something else, set `CT2_MODEL_DIR` explicitly:
```bash
export CT2_MODEL_DIR=/absolute/path/to/your/checkpoint
uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Check `BACKEND_URL/health` afterward — `"engine"` will say `"ctranslate2"`
if it loaded, or the startup log / `"error"` field will say exactly why
not if it didn't. Compare a real transcription's `processingSeconds` field
(in the `/api/transcribe` response) against the old transformers+peft path
before Saturday — that's the actual "confirm latency is acceptable over a
real network round-trip" check from the original ask, and it needs a real
checkpoint loaded to mean anything.
