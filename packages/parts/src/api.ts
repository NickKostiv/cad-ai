import type { PartProposal } from "./proposal";
import type { Check } from "./supplier";
import type { Dimension, Issue } from "./templates";

export type AssistantMode = "claude" | "demo";

export type ChatEvents = {
  delta: { text: string };
  part_proposal: PartProposal;
  done: Record<string, never>;
  error: { message: string };
};

export type BuildResult = {
  mesh: { vertices: number[]; normals: number[]; triangles: number[]; edges: number[] };
  dimensions: Dimension[];
  flat: { widthMm: number; lengthMm: number };
  checks: Check[];
};

export type Rejection = { message: string; issues: Issue[]; checks: Check[] };
