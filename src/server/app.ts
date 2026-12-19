import { Hono } from "hono";
import { PlanInputSchema } from "../shared/schema";
import { DEFAULT_GEMINI_MODEL, GeminiClient, LlmRequestError, MockClient, type LlmClient } from "./llm";
import { generatePlan, PlanGenerationError } from "./plan";

export type Env = {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
};

type RateBucket = {
  count: number;
  resetAt: number;
};

const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

export type AppOptions = {
  llmFactory?: (env: Env) => LlmClient;
};

function defaultLlmFactory(env: Env): LlmClient {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (apiKey) {
    const model = env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
    return new GeminiClient(apiKey, model);
  }
  return new MockClient();
}

export function createApp(opts: AppOptions = {}) {
  const app = new Hono<{ Bindings: Env }>();
  const llmFactory = opts.llmFactory ?? defaultLlmFactory;

  // Per-isolate in-memory rate limiter (10 requests per 10 minutes per IP).
  // In multi-region Cloudflare Workers deployments, swap this for Durable Objects or KV.
  const buckets = new Map<string, RateBucket>();

  function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const existing = buckets.get(ip);

    if (!existing || now >= existing.resetAt) {
      buckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
      return { allowed: true, retryAfterSec: 0 };
    }

    if (existing.count >= RATE_LIMIT_MAX) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      return { allowed: false, retryAfterSec };
    }

    existing.count += 1;
    return { allowed: true, retryAfterSec: 0 };
  }

  app.get("/api/health", (c) => c.json({ ok: true }));

  app.post("/api/plan", async (c) => {
    const ip = c.req.header("cf-connecting-ip")?.trim() || "local";
    const limit = checkRateLimit(ip);
    if (!limit.allowed) {
      c.header("Retry-After", String(limit.retryAfterSec));
      return c.json(
        {
          error: "Rate limit exceeded. Maximum 10 plans per 10 minutes.",
          retryAfterSec: limit.retryAfterSec,
        },
        429
      );
    }

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON request body." }, 400);
    }

    const parsed = PlanInputSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: "Invalid input.",
          issues: parsed.error.issues.map((i) => ({
            path: i.path.join("."),
            message: i.message,
          })),
        },
        400
      );
    }

    const llm = llmFactory(c.env ?? {});
    const startedAt = Date.now();

    try {
      const plan = await generatePlan(parsed.data, llm);
      const latencyMs = Date.now() - startedAt;
      return c.json({
        plan,
        meta: {
          mode: llm.mode,
          model: llm.model,
          latencyMs,
        },
      });
    } catch (err) {
      if (err instanceof PlanGenerationError || err instanceof LlmRequestError) {
        return c.json({ error: err.message }, 502);
      }
      return c.json({ error: "Upstream planning service failed. Please try again." }, 502);
    }
  });

  return app;
}
