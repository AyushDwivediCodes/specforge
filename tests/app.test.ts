import { describe, expect, it } from "vitest";
import { createApp } from "../src/server/app";
import { MockClient } from "../src/server/llm";

const VALID_BODY = {
  requirements:
    "We need an internal logistics dashboard to track warehouse inventory, assign drivers to daily routes, and log delivery outcomes.",
  projectType: "internal-tool",
};

describe("SpecForge API", () => {
  it("returns ok on GET /api/health", async () => {
    const app = createApp({ llmFactory: () => new MockClient() });
    const res = await app.request("/api/health", {}, {});
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("returns 400 when requirements are too short", async () => {
    const app = createApp({ llmFactory: () => new MockClient() });
    const res = await app.request(
      "/api/plan",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requirements: "too short" }),
      },
      {}
    );
    expect(res.status).toBe(400);
    const data = (await res.json()) as { error: string; issues: unknown[] };
    expect(data.issues.length).toBeGreaterThan(0);
  });

  it("returns 200 with demo meta for a valid request", async () => {
    const app = createApp({ llmFactory: () => new MockClient() });
    const res = await app.request(
      "/api/plan",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(VALID_BODY),
      },
      {}
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      plan: { userStories: unknown[] };
      meta: { mode: string; model: string; latencyMs: number };
    };
    expect(data.meta.mode).toBe("demo");
    expect(data.meta.model).toBe("demo-mock");
    expect(data.plan.userStories.length).toBeGreaterThan(0);
  });

  it("enforces the per-IP rate limit of 10 requests per window", async () => {
    const app = createApp({ llmFactory: () => new MockClient() });
    const init = {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "cf-connecting-ip": "203.0.113.42",
      },
      body: JSON.stringify(VALID_BODY),
    };

    for (let i = 0; i < 10; i++) {
      const res = await app.request("/api/plan", init, {});
      expect(res.status).toBe(200);
    }

    const eleventh = await app.request("/api/plan", init, {});
    expect(eleventh.status).toBe(429);
    expect(eleventh.headers.get("Retry-After")).toBeTruthy();
  });
});
