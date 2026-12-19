import { z } from "zod";

export const ProjectTypeSchema = z.enum(["web", "mobile", "internal-tool", "api"]);
export type ProjectType = z.infer<typeof ProjectTypeSchema>;

export const PlanInputSchema = z.object({
  requirements: z
    .string()
    .trim()
    .min(30, "Please provide at least 30 characters of client requirements.")
    .max(6000, "Requirements must be 6,000 characters or fewer."),
  projectType: ProjectTypeSchema.optional().default("web"),
});
export type PlanInput = z.infer<typeof PlanInputSchema>;

export const PrioritySchema = z.enum(["Must", "Should", "Could"]);
export type Priority = z.infer<typeof PrioritySchema>;

export const HttpMethodSchema = z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]);
export type HttpMethod = z.infer<typeof HttpMethodSchema>;

export const UserStorySchema = z.object({
  id: z.string().min(1),
  role: z.string().min(1),
  goal: z.string().min(1),
  benefit: z.string().min(1),
  priority: PrioritySchema,
  acceptanceCriteria: z.array(z.string().min(1)).min(1),
  estimatePoints: z.number().int().positive().max(21),
});
export type UserStory = z.infer<typeof UserStorySchema>;

export const DataFieldSchema = z.object({
  name: z.string().min(1),
  type: z.string().min(1),
  notes: z.string().optional(),
});

export const DataEntitySchema = z.object({
  entity: z.string().min(1),
  fields: z.array(DataFieldSchema).min(1),
});

export const ApiEndpointSchema = z.object({
  method: HttpMethodSchema,
  path: z.string().min(1),
  description: z.string().min(1),
});

export const MilestoneSchema = z.object({
  name: z.string().min(1),
  durationDays: z.number().int().positive(),
  deliverables: z.array(z.string().min(1)).min(1),
});

export const RiskSchema = z.object({
  risk: z.string().min(1),
  mitigation: z.string().min(1),
});

export const PlanSchema = z.object({
  summary: z.string().min(1),
  assumptions: z.array(z.string().min(1)),
  clarifyingQuestions: z.array(z.string().min(1)),
  userStories: z.array(UserStorySchema).min(1),
  dataModel: z.array(DataEntitySchema),
  apiEndpoints: z.array(ApiEndpointSchema),
  milestones: z.array(MilestoneSchema),
  risks: z.array(RiskSchema),
});
export type Plan = z.infer<typeof PlanSchema>;

export type PlanMeta = {
  mode: "gemini" | "demo";
  model: string;
  latencyMs: number;
};

export type PlanResponse = {
  plan: Plan;
  meta: PlanMeta;
};
