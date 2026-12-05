# EvalBench

**Automated prompt regression testing, hybrid deterministic + LLM-as-a-Judge grading, and live side-by-side diff tracking for production AI systems.**

> **Live Demo:** [**https://eval-bench-delta.vercel.app**](https://eval-bench-delta.vercel.app)  
> *Note: Hosted on Render's $0 free tier — if the backend has been idle for 15+ minutes, expect a ~20s cold start while the **Waking up free-tier server…** banner automatically polls `/health` and switches to **Engine Ready**.*

![EvalBench Demo](Docs/demo.gif)

---

## The Problem

Shipping LLM features in production has a notorious failure mode: **silent regressions**.

When an engineer tweaks a system prompt to fix one bug (e.g., *"Stop approving refunds without an order ID"*), it frequently breaks previously working behavior (e.g., *"Now it refuses valid refunds, leaks internal instructions on prompt injection, or wraps JSON in markdown fences that crash downstream parsers"*).

Most teams still validate prompt changes by manually chatting with the model 2–3 times ("vibe-checking") and hoping nothing broke—leaving broken JSON schemas, policy violations, and latency spikes to be discovered by users in production.

## The Solution

**EvalBench brings unit testing and CI-style regression diffs to LLM prompts.**

Instead of manual spot-checks, teams save fixed suites of real-world edge cases—each paired with strict code assertions (JSON validity, required keys, regex guardrails, latency caps) and a semantic grading rubric. Whenever a prompt is edited, EvalBench:

1. **Runs every test case automatically** against the target model with bounded concurrency and real-time streaming.
2. **Grades outputs in two layers** — fast, deterministic Python checks catch structural/security failures instantly, while an LLM-as-a-Judge scores nuanced policy adherence (`1–5`) with a written rationale.
3. **Surfaces regressions side-by-side** — comparing any two historical runs to highlight exact **FIXED** cases, **REGRESSIONS**, pass-rate shifts, and latency deltas before a prompt is ever shipped.

### Practical Use Cases (Pre-Seeded in the Live Demo)
- **Policy & Security Guardrails (`Customer Support Refund Bot`):** Verifies that a support agent enforces 30-day return rules, requests missing order IDs, stays polite under profanity, and blocks prompt-injection / system-prompt leak attempts.
- **Structured Data Extraction (`Invoice JSON Extractor`):** Ensures raw model outputs parse as strict JSON with required schema keys across messy inputs (missing fields, multi-currency totals, malformed dates) without breaking downstream parsers.

---

## 30-Second Walkthrough

1. **Instant Sandbox Load** — Opens directly into the pre-seeded **Customer Support Refund Bot** suite (zero login wall) showing **Baseline Run (Prompt v1)** at `3/6` passing with explicit failure reasons.
2. **One-Click Prompt Iteration** — Click **Load Improved Prompt v2** (or edit the system prompt directly) and hit **Run Evaluation**.
3. **Live SSE Streaming** — Watch test cases evaluate concurrently and stream row-by-row with deterministic check badges, `1–5` judge scores, rationales, and latency.
4. **Regression Diff Matrix** — Inspect the side-by-side diff against Baseline v1 to verify emerald **FIXED** cases, red **REGRESSION** alerts, and aggregate pass-rate / latency deltas.

---

## System Architecture

```mermaid
flowchart LR
    UI["React + TypeScript + Recharts<br/>SSE ReadableStream (Vercel)"] -->|"HTTPS /health & /api/*<br/>(Same-Origin Rewrite Proxy)"| API["FastAPI + Uvicorn<br/>asyncio.Semaphore(2) (Render)"]
    API -->|"Prompt Generation &<br/>Structured JSON Judge<br/>(429/500/503 Backoff)"| GEMINI["Google Gemini API<br/>(google-genai SDK)"]
    API -->|"SQLAlchemy Async + asyncpg<br/>(pool_pre_ping, SSL)"| DB[("Neon Serverless<br/>PostgreSQL 16")]
