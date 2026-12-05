# EvalBench

**Automated prompt regression testing, hybrid deterministic + LLM-as-a-Judge grading, and live side-by-side diff tracking for production AI systems.**

> **Live Demo:** [**https://eval-bench-delta.vercel.app**](https://eval-bench-delta.vercel.app)  
> *Note: Hosted on Render's $0 free tier — if the backend has been idle for 15+ minutes, expect a ~20s cold start while the **Waking up free-tier server…** banner automatically polls `/health` and switches to **Engine Ready**.*

![EvalBench Demo](Docs/demo.gif)

---

## 30-Second Walkthrough

1. **Instant Sandbox Load** — Opens directly into the pre-seeded **Customer Support Refund Bot** suite (zero login wall) showing **Baseline Run (Prompt v1)** with `3/6` passing and explicit failure reasons.
2. **One-Click Prompt Iteration** — Click **Load Improved Prompt v2** (or edit the system prompt directly) and hit **Run Evaluation**.
3. **Live SSE Streaming** — Watch test cases evaluate concurrently and stream row-by-row with deterministic checks, `1–5` judge scores, rationales, and latency.
4. **Regression Diff Matrix** — Compare any two runs side-by-side to inspect emerald **FIXED** cases, red **REGRESSION** alerts, and aggregate pass-rate / latency deltas.

---

## System Architecture

```mermaid
flowchart LR
    UI["React + TypeScript + Recharts<br/>SSE ReadableStream (Vercel)"] -->|"HTTPS /health & /api/*<br/>(Same-Origin Rewrite Proxy)"| API["FastAPI + Uvicorn<br/>asyncio.Semaphore(2) (Render)"]
    API -->|"Prompt Generation &<br/>Structured JSON Judge<br/>(429/500/503 Backoff)"| GEMINI["Google Gemini API<br/>(google-genai SDK)"]
    API -->|"SQLAlchemy Async + asyncpg<br/>(pool_pre_ping, SSL)"| DB[("Neon Serverless<br/>PostgreSQL 16")]
```

---

## Engineering Highlights

- **Bounded Async Concurrency & Transient Fault Tolerance**: Evaluation runs fan out across test cases using `asyncio.Semaphore(2)` to respect free-tier RPM limits without stalling the event loop. Both candidate generation and LLM-as-a-Judge calls share an exponential backoff retry helper with jitter for transient `429 RESOURCE_EXHAUSTED`, `503 UNAVAILABLE`, and `500 ServerError` responses.
- **Hybrid Grading Engine**: Every model output passes through a deterministic Python assertion suite (strict raw JSON parsing, `required_keys`, `must_match_regex`, `must_not_match_regex`, and `max_latency_ms`) paired with a structured-JSON Gemini LLM-as-a-Judge (`score` 1–5 + 1-sentence rationale). A case passes strictly when `deterministic_passed == True AND judge_score >= 4`.
- **Row-by-Row SSE Streaming (`fetch` + `ReadableStream`)**: `POST /api/runs/stream` emits incremental `run_started`, `case_result`, and `run_completed` Server-Sent Events as tasks finish via `asyncio.as_completed`, persisting each `EvalResult` row to Neon sequentially on completion while updating the React UI without page reloads.
- **Abuse Protection with Memory-Only BYOK**: An in-memory sliding-window IP rate limiter caps hosted demo usage at 5 runs/hour per IP (returning HTTP `429` with `Retry-After`). Users can paste their own Gemini API key into the BYOK Settings Drawer — held strictly in React component state (never written to `localStorage`, logs, or PostgreSQL) and forwarded exclusively via the `X-Gemini-Api-Key` header to bypass the demo cap.
- **Neon Serverless Connection Hardening**: `database.py` normalizes standard `postgresql://` / `postgres://` URIs to `postgresql+asyncpg://`, strips incompatible libpq query parameters (`sslmode`, `channel_binding`), enforces `connect_args={"ssl": True}`, and enables `pool_pre_ping=True` with `pool_recycle=300` to survive serverless compute scale-to-zero smoothly.
- **Ad-Blocker-Safe Same-Origin Proxy**: `frontend/vercel.json` rewrites `/health` and `/api/:path*` to the Render backend so requests stay same-origin on Vercel, avoiding cross-origin tracker blockers and CORS preflight overhead.

---

## Tech Stack

| Layer | Technology | Hosting |
| :--- | :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide Icons | Vercel (Free Tier) |
| **Backend** | Python 3.13, FastAPI, Uvicorn, Pydantic v2, Asyncio SSE | Render (Free Tier) |
| **Database** | PostgreSQL 16 (`sqlalchemy[asyncio]` + `asyncpg`) | Neon Serverless (Free Tier) |
| **LLM Provider** | Google Gemini API (`google-genai`, configurable `GEMINI_MODEL`) | Google AI Studio |

---

## Local Setup

### Prerequisites
- Python 3.11+
- Node.js 20+
- A [Neon](https://neon.tech) PostgreSQL connection string and a [Google AI Studio](https://aistudio.google.com) Gemini API key

### 1. Backend (FastAPI + Neon)

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend\.env with your DATABASE_URL and GEMINI_API_KEY

uvicorn app.main:app --reload --port 8000
```

Startup automatically creates the 4 PostgreSQL tables (`suites`, `test_cases`, `eval_runs`, `eval_results`) and idempotently seeds both demo suites (6 edge cases each) plus their Baseline Run v1 snapshots. Swagger UI is available at `http://127.0.0.1:8000/docs`.

### 2. Frontend (Vite + React)

```powershell
cd frontend
npm install
Copy-Item .env.example .env
# Defaults to VITE_API_URL=http://127.0.0.1:8000

npm run dev
```

Open `http://localhost:5173` in your browser.
