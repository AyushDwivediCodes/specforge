# SpecForge

[![CI](https://github.com/AyushDwivediCodes/specforge/actions/workflows/ci.yml/badge.svg)](https://github.com/AyushDwivediCodes/specforge/actions/workflows/ci.yml)

SpecForge turns client notes into an engineering plan. Paste a brief, choose a project type, and generate user stories, acceptance criteria, a data model, API endpoints, milestones, and risks. The plan also lists assumptions and questions to discuss with the client.

![SpecForge showing a generated plan](docs/screenshot.png)

## Run locally

Install Node.js 22 and run the following from the repository root.

```bash
npm ci
npm run build
npm run dev:api
```

Open http://127.0.0.1:8787. Without a Gemini key, the app returns a deterministic sample plan. To generate plans from your own briefs, copy `.dev.vars.example` to `.dev.vars` and set `GEMINI_API_KEY` before starting the worker. You can override the model with `GEMINI_MODEL`.

For frontend development, keep the worker running and start `npm run dev:web` in a second terminal. Vite proxies API requests to the worker on port 8787.

## How it works

The React interface sends the brief to a Hono endpoint. The server validates the request and asks Gemini for a JSON plan. A shared Zod schema checks the response. If validation fails, the server makes one repair attempt before returning an error.

The interface lets you copy or download the plan as Markdown. It keeps the last five plans in browser local storage. The worker also limits requests per IP within each isolate, so the limit is not shared across all instances.

The project uses TypeScript, React, Hono, Zod, Vitest, and Cloudflare Workers.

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


## Checks

```bash
npm run typecheck
npm test
npm run build
```

Tests cover plan validation and retries, API responses, and Markdown export. GitHub Actions runs these checks on pushes and pull requests to `main`.
