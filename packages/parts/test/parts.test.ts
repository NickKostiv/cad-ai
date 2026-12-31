import { importSTEP, isShape3D, measureVolume } from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import { bracket, checkSupplierLimits, demoMark, flatPattern, flatPatternDxf, shelf, supplierLimits, type Template } from "../src/index";
import { buildSolid, loadKernel, previewMesh, stepFile } from "../src/kernel";

const suggested = (template: Template, changes: Record<string, number> = {}) => ({
  ...Object.fromEntries(Object.entries(template.fields).map(([key, field]) => [key, field.suggested])),
  ...changes,
});

function partOf(template: Template, changes?: Record<string, number>) {
  const result = template.prepare(suggested(template, changes));
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.value.part;
}

const issueKeys = (template: Template, changes: Record<string, number>) => {
  const result = template.prepare(suggested(template, changes));
  return result.ok ? [] : result.issues.map((issue) => issue.key);
};

const cases = [
  {
    template: bracket,
    size: [40, 50, 60],
    flatLengthMm: 106.5239,
    bends: [58.2619],
    holes: [[20, 28], [20, 83.5239]],
    volumeMm3: 8458.451,
  },
  {
    template: shelf,
    size: [300, 120, 60],
    flatLengthMm: 193.0478,
    bends: [58.2619, 174.7858],
    holes: [[40, 28], [260, 28]],
    volumeMm3: 115976.327,
  },
];

function dxfEntities(file: string) {
  const lines = file.split("\r\n");
  const body = lines.slice(lines.indexOf("ENTITIES") + 1);
  const entities: Record<string, string>[] = [];
  for (let index = 0; index + 1 < body.length; index += 2) {
    const code = body[index] ?? "";
    const value = body[index + 1] ?? "";
    if (code === "0") entities.push({ type: value });
    else Object.assign(entities.at(-1) ?? {}, { [code]: value });
  }
  return entities;
}

describe.each(cases)("$template.id", ({ template, size, flatLengthMm, bends, holes, volumeMm3 }) => {
  beforeAll(loadKernel);

  it("matches the flat pattern worked out by hand, also in the DXF", () => {
    const flat = flatPattern(partOf(template), 0.44);
    expect(flat.lengthMm).toBeCloseTo(flatLengthMm, 3);
    const entities = dxfEntities(flatPatternDxf(flat, { title: "test", demo: true }));
    const cut = entities.filter((entity) => entity.type === "LINE" && entity["8"] === "CUT");
    expect(Math.max(...cut.map((entity) => Number(entity["10"])))).toBe(size[0]);
    expect(Math.max(...cut.map((entity) => Number(entity["20"])))).toBeCloseTo(flatLengthMm, 3);
    const bendLines = entities.filter((entity) => entity["8"] === "BEND").map((entity) => Number(entity["20"]));
    expect(bendLines).toHaveLength(bends.length);
    bends.forEach((y, index) => expect(bendLines[index]).toBeCloseTo(y, 3));
    const circles = entities.filter((entity) => entity.type === "CIRCLE");
    expect(circles).toHaveLength(holes.length);
    holes.forEach(([x, y], index) => {
      expect(Number(circles[index]?.["10"])).toBeCloseTo(x ?? 0, 3);
      expect(Number(circles[index]?.["20"])).toBeCloseTo(y ?? 0, 3);
      expect(Number(circles[index]?.["40"])).toBe(2.5);
    });
    expect(entities.some((entity) => entity["1"] === demoMark)).toBe(true);
  });

  it("writes a STEP file that reads back with the same size and volume", async () => {
    const file = await stepFile(buildSolid(partOf(template)), { title: "test", demo: true });
    expect(file).toContain(demoMark);
    const shape = await importSTEP(new Blob([file]));
    if (!isShape3D(shape)) throw new Error("The STEP file has no solid");
    const { width, height, depth } = shape.boundingBox;
    [width, height, depth].forEach((value, index) => expect(value).toBeCloseTo(size[index] ?? 0, 2));
    expect(measureVolume(shape)).toBeCloseTo(volumeMm3, 1);
  });

  it("builds a preview mesh", () => {
    const mesh = previewMesh(buildSolid(partOf(template)));
    expect(mesh.triangles.length).toBeGreaterThan(0);
    expect(mesh.edges.length).toBeGreaterThan(0);
  });
});

describe("size checks", () => {
  it("accepts the range ends and rejects values just outside", () => {
    expect(issueKeys(bracket, { widthMm: 15 })).toEqual([]);
    expect(issueKeys(bracket, { widthMm: 14.9 })).toEqual(["widthMm"]);
    expect(issueKeys(bracket, { widthMm: 300 })).toEqual([]);
    expect(issueKeys(bracket, { widthMm: 300.1 })).toEqual(["widthMm"]);
    expect(issueKeys(bracket, { thicknessMm: 2.5 })).toEqual(["thicknessMm"]);
    expect(issueKeys(bracket, { widthMm: Number.NaN })).toEqual(["widthMm"]);
  });

  it("rejects a hole as wide as the flat area", () => {
    expect(issueKeys(bracket, { uprightMm: 16, holeDiameterMm: 12 })).toEqual(["uprightMm"]);
    expect(issueKeys(bracket, { uprightMm: 16.1, holeDiameterMm: 12 })).toEqual([]);
  });

  it("rejects shelf holes that overlap or leave the sheet", () => {
    expect(issueKeys(shelf, { widthMm: 80, holeInsetMm: 37.5 })).toEqual(["holeInsetMm"]);
    expect(issueKeys(shelf, { widthMm: 80, holeInsetMm: 37 })).toEqual([]);
  });
});

describe("supplier limits", () => {
  const source = { supplier: "Test", document: "Test sheet", date: "2026-01-01" };

  it("reports every rule as unchecked while no supplier is chosen", () => {
    const checks = checkSupplierLimits(partOf(bracket), "mild-steel");
    expect(checks.every((check) => check.status === "unchecked")).toBe(true);
  });

  it.each([
    ["minFlangeMm", 50],
    ["minInnerRadiusMm", 2],
    ["minHoleToEdgeMm", 17.5],
    ["minHoleToBendMm", 20.5],
  ] as const)("%s passes at the limit and fails just above it", (id, limit) => {
    const status = (value: number) =>
      checkSupplierLimits(partOf(bracket), "mild-steel", { ...supplierLimits, [id]: { ...source, value } }).find(
        (check) => check.id === id,
      )?.status;
    expect(status(limit)).toBe("pass");
    expect(status(limit + 0.01)).toBe("fail");
  });
});
