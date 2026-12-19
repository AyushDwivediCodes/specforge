import type { Plan } from "./schema";

function escapePipe(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

export function getTotalStoryPoints(plan: Plan): number {
  return plan.userStories.reduce((sum, story) => sum + story.estimatePoints, 0);
}

export function planToMarkdown(plan: Plan): string {
  const totalPoints = getTotalStoryPoints(plan);
  const totalDays = plan.milestones.reduce((sum, m) => sum + m.durationDays, 0);
  const lines: string[] = [];

  lines.push("# Delivery Plan");
  lines.push("");
  lines.push("## Summary");
  lines.push("");
  lines.push(plan.summary);
  lines.push("");
  lines.push(`**Total Story Points:** ${totalPoints}  `);
  lines.push(`**Estimated Timeline:** ${totalDays} day(s)`);
  lines.push("");

  if (plan.assumptions.length > 0) {
    lines.push("## Assumptions");
    lines.push("");
    for (const item of plan.assumptions) {
      lines.push(`- ${item}`);
    }
    lines.push("");
  }

  if (plan.clarifyingQuestions.length > 0) {
    lines.push("## Clarifying Questions");
    lines.push("");
    plan.clarifyingQuestions.forEach((q, idx) => {
      lines.push(`${idx + 1}. ${q}`);
    });
    lines.push("");
  }

  lines.push("## User Stories");
  lines.push("");
  for (const story of plan.userStories) {
    lines.push(`### ${story.id} (${story.priority} · ${story.estimatePoints} pts)`);
    lines.push("");
    lines.push(`As a **${story.role}**, I want to ${story.goal} so that ${story.benefit}.`);
    lines.push("");
    lines.push("**Acceptance Criteria:**");
    for (const ac of story.acceptanceCriteria) {
      lines.push(`- [ ] ${ac}`);
    }
    lines.push("");
  }

  if (plan.dataModel.length > 0) {
    lines.push("## Data Model");
    lines.push("");
    for (const entity of plan.dataModel) {
      lines.push(`### ${entity.entity}`);
      lines.push("");
      lines.push("| Field | Type | Notes |");
      lines.push("| --- | --- | --- |");
      for (const field of entity.fields) {
        lines.push(
          `| \`${escapePipe(field.name)}\` | \`${escapePipe(field.type)}\` | ${escapePipe(field.notes ?? "")} |`
        );
      }
      lines.push("");
    }
  }

  if (plan.apiEndpoints.length > 0) {
    lines.push("## API Endpoints");
    lines.push("");
    lines.push("| Method | Path | Description |");
    lines.push("| --- | --- | --- |");
    for (const ep of plan.apiEndpoints) {
      lines.push(
        `| \`${ep.method}\` | \`${escapePipe(ep.path)}\` | ${escapePipe(ep.description)} |`
      );
    }
    lines.push("");
  }

  if (plan.milestones.length > 0) {
    lines.push("## Milestones");
    lines.push("");
    for (const m of plan.milestones) {
      lines.push(`### ${m.name} (${m.durationDays} day(s))`);
      lines.push("");
      for (const d of m.deliverables) {
        lines.push(`- ${d}`);
      }
      lines.push("");
    }
  }

  if (plan.risks.length > 0) {
    lines.push("## Risks & Mitigations");
    lines.push("");
    lines.push("| Risk | Mitigation |");
    lines.push("| --- | --- |");
    for (const r of plan.risks) {
      lines.push(`| ${escapePipe(r.risk)} | ${escapePipe(r.mitigation)} |`);
    }
    lines.push("");
  }

  return lines.join("\n").trim() + "\n";
}
