import type { MaterialId } from "./materials";
import { findTemplate } from "./templates";

const millimetresPerUnit = { mm: 1, cm: 10, m: 1000, in: 25.4 } as const;

export type Unit = keyof typeof millimetresPerUnit;
export const units: readonly Unit[] = ["mm", "cm", "m", "in"];

export type StatedSize = { key: string; value: number; unit: Unit };

export type PartProposal = {
  templateId: string;
  material: MaterialId | null;
  params: Record<string, number>;
  convertedFrom: Record<string, string>;
  missing: string[];
};

export const toMillimetres = (value: number, unit: Unit) =>
  Math.round(value * millimetresPerUnit[unit] * 100) / 100;

export function createProposal(
  templateId: string,
  material: MaterialId | null,
  sizes: readonly StatedSize[],
): PartProposal | null {
  const template = findTemplate(templateId);
  if (!template) return null;
  const proposal: PartProposal = { templateId, material, params: {}, convertedFrom: {}, missing: [] };
  for (const { key, value, unit } of sizes) {
    if (!Object.hasOwn(template.fields, key) || !Number.isFinite(value)) continue;
    proposal.params[key] = toMillimetres(value, unit);
    if (unit !== "mm") proposal.convertedFrom[key] = `${value} ${unit}`;
  }
  proposal.missing = Object.keys(template.fields).filter((key) => proposal.params[key] === undefined);
  return proposal;
}
