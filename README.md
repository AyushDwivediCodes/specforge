# SpecForge

[![CI](https://github.com/AyushDwivediCodes/specforge/actions/workflows/ci.yml/badge.svg)](https://github.com/AyushDwivediCodes/specforge/actions/workflows/ci.yml)

Turn raw client requirements or messy discovery notes into a **delivery-ready engineering plan** — complete with an executive summary, assumptions, clarifying questions, prioritized user stories with acceptance criteria and story points, relational data model, REST API design, milestones, and risks with mitigations.

Built with **TypeScript, React, Hono, Zod, Vitest, Gemini API, and Cloudflare Workers**.

![SpecForge UI generating a live delivery plan with Gemini](docs/screenshot.png)

## Why SpecForge

Most client projects start with ambiguous bullets, call transcripts, or WhatsApp messages. SpecForge bridges the gap between *"here's what the client said"* and *"here's what the team can estimate, validate, and ship"* — while treating LLM output as untrusted input validated through strict runtime schemas.

## Features

- **Structured Delivery Plans:** Generates summary, assumptions, clarifying questions, prioritized user stories (`Must` / `Should` / `Could` + acceptance criteria + Fibonacci estimates), data model entities, REST API endpoints, milestones, and risks.
- **Schema-Validated LLM Pipeline:** Validates every model response with a shared **Zod** schema (`src/shared/schema.ts`), strips markdown code fences, and runs a targeted **single repair retry** if the first output fails JSON or schema validation.
- **Deterministic Offline Demo Mode:** Runs cleanly without an API key (for local previews, reviewers, and CI) using a realistic mock enterprise brief and clearly indicates demo mode in the UI.
- **Markdown Export & Local History:** One-click copy or `.md` download with formatted tables and story-point totals; keeps the last 5 plans in `localStorage`.
- **Edge-Ready Rate Limiting:** Built on Hono for Cloudflare Workers with a per-IP sliding window limit (10 requests / 10 min per isolate).

## Architecture

```mermaid
flowchart LR
    UI["React + Vite UI"] -->|POST /api/plan| API["Hono API (Cloudflare Workers)"]
    API --> RL["Per-IP Rate Limiter (10 / 10m)"]
    RL --> V["Zod Input Validation"]
    V -->|GEMINI_API_KEY set| G["Gemini API (JSON mode)"]
    V -->|No key| M["MockClient (Demo Mode)"]
    G --> P["Strip Fences + JSON.parse + Zod PlanSchema"]
    M --> P
    P -->|Valid| RES["Return Plan + Meta"]
    P -->|Invalid (attempt 1)| R["Repair Prompt (Retry Once)"]
    R --> G
    R -->|Still invalid| ERR["502 PlanGenerationError"]
```

## Quick Start

```bash
npm install
npm run typecheck
npm test
npm run build
```

Run locally (API + Web UI in two terminals):

```bash
# Optional: enable live Gemini generation
cp .dev.vars.example .dev.vars   # add GEMINI_API_KEY

# Terminal 1 — Hono Worker API on http://127.0.0.1:8787
npm run dev:api

# Terminal 2 — Vite React UI (proxies /api to 127.0.0.1:8787)
npm run dev:web
```

Or serve both the built frontend and API together via Wrangler:

```bash
npm run build
npm run dev:api
# Open http://127.0.0.1:8787
```

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | No | Google AI Studio / Gemini API key. When omitted, SpecForge runs in deterministic `demo` mode. |
| `GEMINI_MODEL` | No | Override the default model (`gemini-3-flash-preview`). |

Never commit `.dev.vars` or API keys — only `.dev.vars.example` is tracked.

## API Contract

### `GET /api/health`
Returns `{ "ok": true }`.

### `POST /api/plan`

Request:
```json
{
  "requirements": "We are a regional distributor managing 3 warehouses and 400 retail shops...",
  "projectType": "internal-tool"
}
```
`projectType` accepts `"web"`, `"mobile"`, `"internal-tool"`, or `"api"` (defaults to `"web"`). `requirements` must be 30–6,000 trimmed characters.

Response (`200 OK`):
```json
{
  "plan": {
    "summary": "...",
    "assumptions": ["..."],
    "clarifyingQuestions": ["..."],
    "userStories": [{ "id": "US-01", "role": "...", "goal": "...", "benefit": "...", "priority": "Must", "acceptanceCriteria": ["..."], "estimatePoints": 5 }],
    "dataModel": [{ "entity": "...", "fields": [{ "name": "id", "type": "uuid", "notes": "Primary key" }] }],
    "apiEndpoints": [{ "method": "GET", "path": "/api/inventory", "description": "..." }],
    "milestones": [{ "name": "...", "durationDays": 7, "deliverables": ["..."] }],
    "risks": [{ "risk": "...", "mitigation": "..." }]
  },
  "meta": {
    "mode": "gemini",
    "model": "gemini-3-flash-preview",
    "latencyMs": 2840
  }
}
```

Error responses: `400` (validation issues), `429` (rate limit exceeded with `Retry-After`), `502` (upstream LLM failure or invalid JSON after retry).

## Design Decisions

- **Shared Zod contract:** Both the server validator and TypeScript types derive from `src/shared/schema.ts`, avoiding drift between prompt output, API validation, and UI rendering.
- **Single repair retry:** LLMs occasionally emit broken JSON or drop required fields. Instead of silently rendering partial objects or retrying indefinitely, SpecForge feeds exact Zod issue paths back to the model once, then fails cleanly with `502`.
- **Clean mock fallback:** Keeping a strict `LlmClient` interface lets tests, CI, and key-less reviewers exercise the exact same validation and rendering pipeline.
- **Edge-first single package:** React static assets and the Hono API deploy as one Cloudflare Worker (`wrangler.jsonc` with `run_worker_first: ["/api/*"]`), keeping latency low and ops minimal.
- **Per-isolate rate limiting:** Protects API quota without extra infrastructure for v1. Note that in-memory buckets reset per Worker isolate; production multi-region deployments should swap in Durable Objects or KV.

## Testing

```bash
npm test
```

Covers:
- `tests/plan.test.ts` — Zod validation, code-fence stripping, repair-retry success, and `PlanGenerationError` on double failure.
- `tests/app.test.ts` — `/api/health`, `400` short-input rejection, `200` demo-mode response, and `429` rate limiting.
- `tests/markdown.test.ts` — Markdown section headings, tables, and story-point aggregation.

## Roadmap

- User authentication and saved team workspaces backed by **Cloudflare D1**.
- Direct export to **Jira**, **Linear**, and **GitHub Issues**.
- Streaming plan generation (SSE) for faster perceived latency on large briefs.
- Distributed rate limiting via Durable Objects and per-user token/cost budgets.
