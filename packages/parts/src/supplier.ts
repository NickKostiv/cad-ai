import { type FoldedPart, flatPattern } from "./foldedPart";
import type { MaterialId } from "./materials";

export type Source = { supplier: string; document: string; date: string };
export type Sourced<T> = Source & { value: T };

export type SupplierLimits = {
  kFactor: Sourced<number> | null;
  stockMm: Sourced<Readonly<Record<MaterialId, readonly number[]>>> | null;
  minInnerRadiusMm: Sourced<number> | null;
  minFlangeMm: Sourced<number> | null;
  minHoleToEdgeMm: Sourced<number> | null;
  minHoleToBendMm: Sourced<number> | null;
  maxFlatSizeMm: Sourced<number> | null;
};

export const supplierLimits: SupplierLimits = {
  kFactor: null,
  stockMm: null,
  minInnerRadiusMm: null,
  minFlangeMm: null,
  minHoleToEdgeMm: null,
  minHoleToBendMm: null,
  maxFlatSizeMm: null,
};

export const demoKFactor = 0.44;

export const kFactorOf = (limits: SupplierLimits) => limits.kFactor?.value ?? demoKFactor;

export type Check = {
  id: keyof SupplierLimits;
  label: string;
  status: "pass" | "fail" | "unchecked";
  message: string;
  source: Source | null;
};

const round = (value: number) => Math.round(value * 100) / 100;

function holeDistances(part: FoldedPart) {
  const last = part.segmentsMm.length - 1;
  const toEdge: number[] = [];
  const toBend: number[] = [];
  for (const { segment, xMm, alongMm, diameterMm } of part.holes) {
    const radius = diameterMm / 2;
    const length = part.segmentsMm[segment] ?? 0;
    toEdge.push(xMm - radius, part.widthMm - xMm - radius);
    (segment === 0 ? toEdge : toBend).push(alongMm - radius);
    (segment === last ? toEdge : toBend).push(length - alongMm - radius);
  }
  return { toEdgeMm: Math.min(...toEdge), toBendMm: Math.min(...toBend) };
}

export function checkSupplierLimits(part: FoldedPart, material: MaterialId, limits = supplierLimits): Check[] {
  const flat = flatPattern(part, kFactorOf(limits));
  const { toEdgeMm, toBendMm } = holeDistances(part);
  const flangeMm =
    Math.min(part.segmentsMm[0] ?? 0, part.segmentsMm.at(-1) ?? 0) + part.innerRadiusMm + part.thicknessMm;

  const check = <T>(
    id: keyof SupplierLimits,
    label: string,
    limit: Sourced<T> | null,
    judge: (value: T) => { ok: boolean; message: string },
  ): Check => {
    if (!limit) return { id, label, status: "unchecked", message: "Not checked by a supplier yet.", source: null };
    const { ok, message } = judge(limit.value);
    const { supplier, document, date } = limit;
    return { id, label, status: ok ? "pass" : "fail", message, source: { supplier, document, date } };
  };
  const atLeast = (actual: number) => (min: number) => ({
    ok: actual >= min,
    message: `${round(actual)} mm, needs at least ${min} mm.`,
  });

  return [
    check("stockMm", "Material and thickness", limits.stockMm, (stock) => ({
      ok: stock[material].includes(part.thicknessMm),
      message: `${part.thicknessMm} mm; available: ${stock[material].join(", ") || "none"}.`,
    })),
    check("minInnerRadiusMm", "Inside bend radius", limits.minInnerRadiusMm, atLeast(part.innerRadiusMm)),
    check("minFlangeMm", "Shortest folded side", limits.minFlangeMm, atLeast(flangeMm)),
    check("minHoleToEdgeMm", "Holes to the edge", limits.minHoleToEdgeMm, atLeast(toEdgeMm)),
    check("minHoleToBendMm", "Holes to the fold", limits.minHoleToBendMm, atLeast(toBendMm)),
    check("maxFlatSizeMm", "Overall sheet size", limits.maxFlatSizeMm, (max) => {
      const size = Math.max(flat.widthMm, flat.lengthMm);
      return { ok: size <= max, message: `${round(size)} mm, at most ${max} mm.` };
    }),
    check("kFactor", "Stretch of the metal in the fold", limits.kFactor, (value) => ({
      ok: true,
      message: `K-factor ${value}.`,
    })),
  ];
}
