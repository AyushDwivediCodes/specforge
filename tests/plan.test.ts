import { describe, expect, it, vi } from "vitest";
import { DEMO_PLAN, type LlmClient } from "../src/server/llm";
import { generatePlan, PlanGenerationError, stripJsonFences } from "../src/server/plan";
import { PlanSchema } from "../src/shared/schema";

const SAMPLE_INPUT = {
  requirements:
    "Build an internal web portal for tracking warehouse stock levels, purchase orders, and daily dispatch orders across three regional branches.",
  projectType: "internal-tool" as const,
};

function makeFakeLlm(outputs: string[]): LlmClient {
  let idx = 0;
  return {
    mode: "demo",
    model: "fake-llm",
    generateJson: vi.fn(async () => {
      const value = outputs[Math.min(idx, outputs.length - 1)];
      idx += 1;
      return value;
    }),
  };
}

describe("PlanSchema", () => {
  it("accepts the deterministic demo plan", () => {
    const result = PlanSchema.safeParse(DEMO_PLAN);
    expect(result.success).toBe(true);
  });

  it("rejects an invalid plan missing required fields", () => {
    const result = PlanSchema.safeParse({
      summary: "Incomplete",
      userStories: [],
    });
    expect(result.success).toBe(false);
  });
});

describe("stripJsonFences", () => {
  it("strips markdown json code fences", () => {
    expect(stripJsonFences("```json\n{\"ok\":true}\n```")).toBe('{"ok":true}');
    expect(stripJsonFences("```\n{\"ok\":true}\n```")).toBe('{"ok":true}');
    expect(stripJsonFences('{"ok":true}')).toBe('{"ok":true}');
  });
});

describe("generatePlan", () => {
  it("parses fenced JSON on the first attempt without retrying", async () => {
    const fenced = "```json\n" + JSON.stringify(DEMO_PLAN) + "\n```";
    const llm = makeFakeLlm([fenced]);

    const plan = await generatePlan(SAMPLE_INPUT, llm);
    expect(plan.userStories.length).toBe(DEMO_PLAN.userStories.length);
    expect(llm.generateJson).toHaveBeenCalledTimes(1);
  });

  it("retries once with a repair prompt when the first response is invalid JSON", async () => {
    const llm = makeFakeLlm(["not valid json {{{", JSON.stringify(DEMO_PLAN)]);

    const plan = await generatePlan(SAMPLE_INPUT, llm);
    expect(plan.summary).toBe(DEMO_PLAN.summary);
    expect(llm.generateJson).toHaveBeenCalledTimes(2);
    const secondPrompt = vi.mocked(llm.generateJson).mock.calls[1][0];
    expect(secondPrompt).toContain("Validation errors:");
  });

  it("retries once on schema violation and throws PlanGenerationError if still invalid", async () => {
    const llm = makeFakeLlm([
      JSON.stringify({ summary: "Missing stories" }),
      JSON.stringify({ summary: "Still invalid", userStories: [] }),
    ]);

    await expect(generatePlan(SAMPLE_INPUT, llm)).rejects.toBeInstanceOf(PlanGenerationError);
    expect(llm.generateJson).toHaveBeenCalledTimes(2);
  });
});
