export const materials = [
  { id: "mild-steel", name: "Mild steel", hint: "Strong and cheap. Rusts unless painted or coated." },
  { id: "stainless-steel", name: "Stainless steel", hint: "Resists rust. Costs more." },
  { id: "aluminium", name: "Aluminium", hint: "Light and does not rust. Softer than steel." },
] as const;

export type MaterialId = (typeof materials)[number]["id"];

export const isMaterialId = (value: unknown): value is MaterialId =>
  materials.some((material) => material.id === value);
