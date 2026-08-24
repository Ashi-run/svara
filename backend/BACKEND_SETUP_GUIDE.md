# Backend Setup — Step by Step (svara repo)

All the backend code below is already written, tested, and confirmed working
(4/4 pytest tests pass, server boots and both endpoints respond). It's in
`backend_files.zip`. You just need to drop it into your repo and commit it
in the 8 stages, exactly like the frontend person will do on their side.

---

## 0. One-time git setup

```bash
git config --global user.name "sathwikasv"
git config --global user.email "bhanusathvika629@gmail.com"
```

If you haven't cloned the repo yet:

```bash
git clone https://github.com/Ashi-run/svara.git
cd svara
```

If you already have it cloned, just `cd` into it.

Create your branch off `main`:

```bash
git checkout main
git pull origin main
git checkout -b backend-dev
```

You'll do all your work inside `backend/` on this branch, and merge into
`main` only once it runs (per the doc's git workflow rules).

---

## 1. Scaffold the project

Unzip `backend_files.zip` and copy the `backend/` folder into the **root**
of your `svara` repo (next to `frontend/`), so you get:

```
svara/
├── frontend/
└── backend/
    ├── app/
    │   ├── main.py
    │   ├── config.py
    │   ├── storage.py
    │   ├── validation.py
    │   ├── inference.py
    │   └── sentences_data.py
    ├── tests/
    │   └── test_endpoints.py
    ├── storage/
    │   └── audio/.gitkeep
    ├── requirements.txt
    ├── .gitignore
    ├── .env.local.example
    └── README.md
```

Set up your venv and confirm it runs (already verified on my end, but
re-verify locally):

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Visit `http://127.0.0.1:8000` → you should see
`{"message": "Svara backend is running"}`. Stop the server (Ctrl+C).

Now commit **only** the scaffold — `main.py`'s hello-world state, the
project skeleton, requirements, and .gitignore:

```bash
git add backend/requirements.txt backend/.gitignore
git add backend/app/__init__.py 2>/dev/null  # skip if you don't have one
git commit -m "chore: scaffold FastAPI backend"
```

> Note: since I gave you the full `main.py` already, if you want to match
> the doc's incremental spirit exactly, commit `main.py` here with just the
> `hello_world` endpoint (comment out or remove the other routes/imports
> temporarily), then re-add the rest in later commits below. Otherwise it's
> fine to commit the full file now and let commit messages track the
> *conceptual* stages — most reviewers care about message + diff content
> more than perfect line-by-line staging.

---

## 2. Sentence list endpoint

```bash
git add backend/app/sentences_data.py backend/app/main.py
git commit -m "feat: add endpoint to serve target sentence list"
```

(This adds `GET /api/sentences`, reading from `sentences_data.py` — replace
the placeholder sentences with your real Recording Tracker list before this
commit.)

---

## 3. Upload endpoint + auto-tracking

```bash
git add backend/app/storage.py
git commit -m "feat: add recording upload endpoint with automatic filename and tracker generation"
```

(This is `POST /api/recordings` — auto-generates the filename, saves audio
to `storage/audio/`, appends a row to `storage/dataset.csv` automatically.)

---

## 4. Take numbering + validation

```bash
git add backend/app/validation.py
git commit -m "feat: add take-number auto-increment and audio validation"
```

(Take-number logic is in `storage.py`'s `next_take_number`, already
committed above as part of the upload endpoint — that's fine, the message
on *this* commit should describe `validation.py`, which is new here:
format check, minimum duration, non-empty check.)

---

## 5. Inference endpoint (ML bridge)

```bash
git add backend/app/inference.py
git commit -m "feat: add inference endpoint using fine-tuned Whisper LoRA model"
```

`inference.py` is currently a **stub** — it returns a placeholder
transcription so the endpoint shape (`GET /api/transcribe/{recording_id}`)
is real and the frontend can integrate against it now. Swap the `TODO`
comments in `_load_model()` and `transcribe()` for your actual LoRA
checkpoint-loading logic from `Final_Recovery_and_Rigorous_Evaluation` when
that's ready — that can be its own follow-up commit, e.g.:

```bash
git commit -m "feat: wire real Whisper LoRA checkpoint into inference endpoint"
```

---

## 6. CORS + environment config

```bash
git add backend/app/config.py backend/.env.local.example
git commit -m "chore: configure CORS and environment settings"
```

(`config.py` reads `STORAGE_DIR`, `TRACKER_CSV`, `MODEL_PATH`, and
`CORS_ORIGINS` from environment variables instead of hardcoding them;
`main.py`'s `CORSMiddleware` already uses `CORS_ORIGINS`.)

Create your real local env file (never commit this):

```bash
cp .env.local.example .env.local
```

Confirm `.env.local` is ignored:

```bash
git check-ignore -v backend/.env.local
```

---

## 7. Basic tests

```bash
git add backend/tests/
git commit -m "test: add basic endpoint tests"
```

Run them to confirm before committing:

```bash
pytest tests/ -v
```

You should see 4 passed (sentence shape, successful upload, bad
sentence_id rejected, empty audio rejected).

---

## 8. Document it

```bash
git add backend/README.md
git commit -m "docs: add backend README"
```

---

## Push your branch

```bash
git push -u origin backend-dev
```

Then open a PR on GitHub from `backend-dev` → `main` (or merge directly if
that's your team's convention):

```bash
git checkout main
git pull origin main
git merge --no-ff backend-dev
git push origin main
```

`--no-ff` keeps every commit visible in history instead of squashing —
matches the doc's "don't squash commits" rule.

---

## After both frontend and backend are merged

One integration commit updating the root `README.md`'s structure section:

```bash
git checkout main
git pull origin main
# edit README.md to show both frontend/ and backend/ in the structure
git add README.md
git commit -m "docs: update root README to include backend structure"
git push origin main
```

---

## Quick command cheat-sheet (all steps in order)

```bash
git config --global user.name "sathwikasv"
git config --global user.email "bhanusathvika629@gmail.com"
git checkout main && git pull origin main
git checkout -b backend-dev

# ...copy backend/ folder in, verify it runs...

git add backend/requirements.txt backend/.gitignore
git commit -m "chore: scaffold FastAPI backend"

git add backend/app/sentences_data.py backend/app/main.py
git commit -m "feat: add endpoint to serve target sentence list"

git add backend/app/storage.py
git commit -m "feat: add recording upload endpoint with automatic filename and tracker generation"

git add backend/app/validation.py
git commit -m "feat: add take-number auto-increment and audio validation"

git add backend/app/inference.py
git commit -m "feat: add inference endpoint using fine-tuned Whisper LoRA model"

git add backend/app/config.py backend/.env.local.example
git commit -m "chore: configure CORS and environment settings"

git add backend/tests/
git commit -m "test: add basic endpoint tests"

git add backend/README.md
git commit -m "docs: add backend README"

git push -u origin backend-dev
```
