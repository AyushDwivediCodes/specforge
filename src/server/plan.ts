import { PlanSchema, type Plan, type PlanInput } from "../shared/schema";
import type { LlmClient } from "./llm";

export class PlanGenerationError extends Error {
  constructor(message: string, public readonly details?: string) {
    super(message);
    this.name = "PlanGenerationError";
  }
}

export function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export function buildPrompt(input: PlanInput): string {
  return [
    "You are a senior software architect creating a delivery-ready engineering plan from raw client requirements.",
    `Target project type: ${input.projectType}.`,
    "Return STRICT JSON ONLY (no markdown fences, no commentary) matching this exact shape:",
    JSON.stringify({
      summary: "Concise 1-2 sentence scope summary specific to the client request",
      assumptions: ["Explicit engineering or business assumption"],
      clarifyingQuestions: ["Specific question to confirm with the client before kickoff"],
      userStories: [
        {
          id: "US-01",
          role: "end user role",
          goal: "action they want to perform",
          benefit: "measurable or practical outcome",
          priority: "Must | Should | Could",
          acceptanceCriteria: ["Testable criterion"],
          estimatePoints: 3,
        },
      ],
      dataModel: [
        {
          entity: "EntityName",
          fields: [{ name: "fieldName", type: "uuid | varchar | integer | boolean | timestamp | enum", notes: "optional" }],
        },
      ],
      apiEndpoints: [
        { method: "GET | POST | PUT | PATCH | DELETE", path: "/api/resource", description: "What it does" },
      ],
      milestones: [
        { name: "M1 — Name", durationDays: 5, deliverables: ["Concrete deliverable"] },
      ],
      risks: [
        { risk: "Specific delivery or technical risk", mitigation: "Concrete mitigation" },
      ],
    }),
    "Constraints:",
    "- Tailor every section directly to the requirements below; avoid generic filler.",
    "- Include 5 to 10 userStories with Fibonacci-style integer estimatePoints (1, 2, 3, 5, 8, or 13).",
    "- Each userStory must have at least 1 acceptanceCriteria item.",
    "- Use only priority values: Must, Should, Could.",
    "- Use only HTTP methods: GET, POST, PUT, PATCH, DELETE.",
    "- Provide 3-6 clarifyingQuestions, 3-6 dataModel entities, 5-10 apiEndpoints, 2-4 milestones, and 3-5 risks.",
    "",
    "Client requirements:",
    input.requirements,
  ].join("\n");
}

function buildRepairPrompt(originalPrompt: string, previousOutput: string, errorSummary: string): string {
  return [
    originalPrompt,
    "",
    "Your previous output failed JSON or schema validation.",
    `Validation errors: ${errorSummary}`,
    "Previous invalid output (truncated):",
    previousOutput.slice(0, 2000),
    "",
    "Return a corrected, complete JSON object matching the exact schema above. Output JSON ONLY.",
  ].join("\n");
}

function parseAndValidate(raw: string): { ok: true; plan: Plan } | { ok: false; error: string } {
  const cleaned = stripJsonFences(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON: ${err instanceof Error ? err.message : "parse error"}`,
    };
  }

  const result = PlanSchema.safeParse(parsed);
  if (!result.success) {
    const summary = result.error.issues
      .slice(0, 8)
      .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
      .join("; ");
    return { ok: false, error: summary };
  }

  return { ok: true, plan: result.data };
}

export async function generatePlan(input: PlanInput, llm: LlmClient): Promise<Plan> {
  const prompt = buildPrompt(input);
  const firstRaw = await llm.generateJson(prompt);
  const firstCheck = parseAndValidate(firstRaw);
  if (firstCheck.ok) {
    return firstCheck.plan;
  }

  const repairPrompt = buildRepairPrompt(prompt, firstRaw, firstCheck.error);
  const secondRaw = await llm.generateJson(repairPrompt);
  const secondCheck = parseAndValidate(secondRaw);
  if (secondCheck.ok) {
    return secondCheck.plan;
  }

  throw new PlanGenerationError(
    "The model returned invalid plan data after retrying once.",
    secondCheck.error
  );
}
