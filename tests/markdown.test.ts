import { describe, expect, it } from "vitest";
import { DEMO_PLAN } from "../src/server/llm";
import { getTotalStoryPoints, planToMarkdown } from "../src/shared/markdown";

describe("planToMarkdown", () => {
  it("renders all major sections and includes the total story points", () => {
    const md = planToMarkdown(DEMO_PLAN);
    const expectedPoints = getTotalStoryPoints(DEMO_PLAN);

    expect(md).toContain("# Delivery Plan");
    expect(md).toContain("## Summary");
    expect(md).toContain(`**Total Story Points:** ${expectedPoints}`);
    expect(md).toContain("## Assumptions");
    expect(md).toContain("## Clarifying Questions");
    expect(md).toContain("## User Stories");
    expect(md).toContain("## Data Model");
    expect(md).toContain("## API Endpoints");
    expect(md).toContain("## Milestones");
    expect(md).toContain("## Risks & Mitigations");
    expect(md).toContain("| Method | Path | Description |");
  });
});
