import type { FoldedPart, Vec3 } from "./foldedPart";

export type Field = {
  label: string;
  help: string;
  min: number;
  max: number;
  suggested: number;
  options?: readonly number[];
};

export type Dimension = { key: string; label: string; valueMm: number; from: Vec3; to: Vec3 };

export type Issue = { key: string | null; message: string };

export type Prepared = { part: FoldedPart; dimensions: Dimension[]; params: Record<string, number> };

export type Template = {
  id: string;
  name: string;
  description: string;
  fields: Readonly<Record<string, Field>>;
  prepare: (input: Readonly<Record<string, number>>) => { ok: true; value: Prepared } | { ok: false; issues: Issue[] };
};

type Definition<K extends string> = {
  id: string;
  name: string;
  description: string;
  fields: Record<K, Field>;
  fit: (params: Record<K, number>) => Issue[];
  fold: (params: Record<K, number>) => FoldedPart;
  dimensions: (params: Record<K, number>) => Dimension[];
};

function hasEvery<K extends string>(
  values: Partial<Record<K, number>>,
  fields: Record<K, Field>,
): values is Record<K, number> {
  for (const key in fields) if (values[key] === undefined) return false;
  return true;
}

function defineTemplate<K extends string>(definition: Definition<K>): Template {
  const { id, name, description, fields, fit, fold, dimensions } = definition;
  return {
    id,
    name,
    description,
    fields,
    prepare: (input) => {
      const issues: Issue[] = [];
      const params: Partial<Record<K, number>> = {};
      for (const key in fields) {
        const field = fields[key];
        const value = input[key];
        if (value === undefined || !Number.isFinite(value)) {
          issues.push({ key, message: `Enter a value for ${field.label.toLowerCase()}.` });
        } else if (field.options && !field.options.includes(value)) {
          issues.push({ key, message: `Choose one of ${field.options.join(", ")} mm.` });
        } else if (value < field.min || value > field.max) {
          issues.push({ key, message: `Use a value from ${field.min} to ${field.max} mm.` });
        } else {
          params[key] = value;
        }
      }
      if (!hasEvery(params, fields)) return { ok: false, issues };
      const fitIssues = fit(params);
      if (fitIssues.length > 0) return { ok: false, issues: fitIssues };
      return { ok: true, value: { part: fold(params), dimensions: dimensions(params), params } };
    },
  };
}

const thicknessMm: Field = {
  label: "Metal thickness",
  help: "How thick the sheet is.",
  min: 1,
  max: 3,
  suggested: 2,
  options: [1, 1.5, 2, 3],
};

const innerRadiusMm: Field = {
  label: "Inside bend radius",
  help: "How rounded the inside of each fold is. Keep the suggestion if you are not sure.",
  min: 1,
  max: 6,
  suggested: 2,
};

const holeDiameterMm: Field = {
  label: "Screw hole diameter",
  help: "Slightly wider than the screw you plan to use.",
  min: 3,
  max: 12,
  suggested: 5,
};

const round = (value: number) => Math.round(value * 100) / 100;

function holeFits(key: string, place: string, room: number, holeDiameter: number): Issue[] {
  if (holeDiameter < room) return [];
  if (room <= 0) return [{ key, message: `The ${place} is too short for the fold. Make it longer.` }];
  return [
    {
      key,
      message: `A ${holeDiameter} mm hole does not fit: the flat area of the ${place} is only ${round(room)} mm. Make it longer or use a smaller hole.`,
    },
  ];
}

const labelGapMm = 14;

export const bracket = defineTemplate({
  id: "l-bracket",
  name: "L-bracket",
  description: "One strip of metal folded once, with a screw hole in each side.",
  fields: {
    widthMm: { label: "Width", help: "Side to side, along the fold.", min: 15, max: 300, suggested: 40 },
    uprightMm: { label: "Upright side", help: "Height of the side that goes against the wall, measured outside.", min: 15, max: 300, suggested: 60 },
    baseMm: { label: "Flat side", help: "Length of the side that sticks out, measured outside.", min: 15, max: 300, suggested: 50 },
    thicknessMm,
    innerRadiusMm,
    holeDiameterMm,
  },
  fit: (p) => {
    const fold = p.innerRadiusMm + p.thicknessMm;
    return [
      ...holeFits("uprightMm", "upright side", p.uprightMm - fold, p.holeDiameterMm),
      ...holeFits("baseMm", "flat side", p.baseMm - fold, p.holeDiameterMm),
      ...holeFits("widthMm", "width", p.widthMm, p.holeDiameterMm),
    ];
  },
  fold: (p) => {
    const fold = p.innerRadiusMm + p.thicknessMm;
    const segmentsMm = [p.uprightMm - fold, p.baseMm - fold];
    return {
      widthMm: p.widthMm,
      thicknessMm: p.thicknessMm,
      innerRadiusMm: p.innerRadiusMm,
      segmentsMm,
      holes: segmentsMm.map((length, segment) => ({
        segment,
        xMm: p.widthMm / 2,
        alongMm: length / 2,
        diameterMm: p.holeDiameterMm,
      })),
    };
  },
  dimensions: (p) => [
    { key: "widthMm", label: "Width", valueMm: p.widthMm, from: [0, p.baseMm + labelGapMm, 0], to: [p.widthMm, p.baseMm + labelGapMm, 0] },
    { key: "uprightMm", label: "Upright side", valueMm: p.uprightMm, from: [-labelGapMm, 0, 0], to: [-labelGapMm, 0, p.uprightMm] },
    { key: "baseMm", label: "Flat side", valueMm: p.baseMm, from: [p.widthMm + labelGapMm, 0, 0], to: [p.widthMm + labelGapMm, p.baseMm, 0] },
  ],
});

export const shelf = defineTemplate({
  id: "wall-shelf",
  name: "Small wall shelf",
  description: "A tray shelf with a back that screws to the wall and a front edge that stops things sliding off.",
  fields: {
    widthMm: { label: "Width", help: "Left to right.", min: 80, max: 800, suggested: 300 },
    depthMm: { label: "Depth", help: "From the wall to the front edge, measured outside.", min: 40, max: 300, suggested: 120 },
    backMm: { label: "Back height", help: "Height of the part that goes against the wall.", min: 20, max: 200, suggested: 60 },
    lipMm: { label: "Front edge height", help: "How far the front edge turns up.", min: 8, max: 80, suggested: 20 },
    holeInsetMm: { label: "Hole distance from the side", help: "From each side of the shelf to the centre of its screw hole.", min: 10, max: 300, suggested: 40 },
    thicknessMm,
    innerRadiusMm,
    holeDiameterMm,
  },
  fit: (p) => {
    const fold = p.innerRadiusMm + p.thicknessMm;
    const issues = holeFits("backMm", "back", p.backMm - fold, p.holeDiameterMm);
    if (p.lipMm - fold <= 0) {
      issues.push({ key: "lipMm", message: `The front edge must be higher than ${round(fold)} mm to leave room for the fold.` });
    }
    if (p.depthMm - 2 * fold <= 0) {
      issues.push({ key: "depthMm", message: `The depth must be more than ${round(2 * fold)} mm to leave room for both folds.` });
    }
    if (p.holeInsetMm * 2 + p.holeDiameterMm >= p.widthMm) {
      issues.push({ key: "holeInsetMm", message: `The two holes would overlap. Use less than ${round((p.widthMm - p.holeDiameterMm) / 2)} mm.` });
    }
    if (p.holeInsetMm <= p.holeDiameterMm / 2) {
      issues.push({ key: "holeInsetMm", message: "The holes would cut through the side. Move them further in." });
    }
    return issues;
  },
  fold: (p) => {
    const fold = p.innerRadiusMm + p.thicknessMm;
    const back = p.backMm - fold;
    return {
      widthMm: p.widthMm,
      thicknessMm: p.thicknessMm,
      innerRadiusMm: p.innerRadiusMm,
      segmentsMm: [back, p.depthMm - 2 * fold, p.lipMm - fold],
      holes: [p.holeInsetMm, p.widthMm - p.holeInsetMm].map((xMm) => ({
        segment: 0,
        xMm,
        alongMm: back / 2,
        diameterMm: p.holeDiameterMm,
      })),
    };
  },
  dimensions: (p) => [
    { key: "widthMm", label: "Width", valueMm: p.widthMm, from: [0, p.depthMm + labelGapMm, 0], to: [p.widthMm, p.depthMm + labelGapMm, 0] },
    { key: "depthMm", label: "Depth", valueMm: p.depthMm, from: [p.widthMm + labelGapMm, 0, 0], to: [p.widthMm + labelGapMm, p.depthMm, 0] },
    { key: "backMm", label: "Back height", valueMm: p.backMm, from: [-labelGapMm, 0, 0], to: [-labelGapMm, 0, p.backMm] },
    { key: "lipMm", label: "Front edge", valueMm: p.lipMm, from: [-labelGapMm, p.depthMm, 0], to: [-labelGapMm, p.depthMm, p.lipMm] },
  ],
});

export const templates: readonly Template[] = [bracket, shelf];

export const findTemplate = (id: string) => templates.find((template) => template.id === id);
