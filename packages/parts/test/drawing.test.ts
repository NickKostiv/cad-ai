import { expect, it } from "vitest";
import { bracket, DrawingError, flatPattern, flatPatternDxf, readFlatDrawing } from "../src/index";

const dxf = (units: number | null, entities: string) =>
  `${units === null ? "" : `0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n${units}\n0\nENDSEC\n`}0\nSECTION\n2\nENTITIES\n${entities}0\nENDSEC\n0\nEOF\n`;

const slot = "0\nLWPOLYLINE\n8\nCUT\n90\n4\n70\n1\n10\n0\n20\n0\n10\n20\n20\n0\n42\n1\n10\n20\n20\n10\n10\n0\n20\n10\n42\n1\n";

it("reads back our own DXF", () => {
  const result = bracket.prepare(
    Object.fromEntries(Object.entries(bracket.fields).map(([key, field]) => [key, field.suggested])),
  );
  if (!result.ok) throw new Error("The suggested sizes must be valid");
  const drawing = readFlatDrawing(flatPatternDxf(flatPattern(result.value.part, 0.44), { title: "test", demo: true }));
  expect(drawing.bounds.widthMm).toBe(40);
  expect(drawing.bounds.heightMm).toBeCloseTo(106.5239, 3);
  expect(drawing.holes.map((hole) => [hole.round, hole.widthMm])).toEqual([[true, 5], [true, 5]]);
  expect(drawing.folds).toHaveLength(1);
});

it("follows arcs inside polylines and converts inches", () => {
  const { bounds } = readFlatDrawing(dxf(1, slot));
  expect(bounds.minX).toBeCloseTo(-5 * 25.4, 1);
  expect(bounds.widthMm).toBeCloseTo(30 * 25.4, 1);
  expect(bounds.heightMm).toBeCloseTo(10 * 25.4, 1);
});

it("reports what it could not read instead of hiding it", () => {
  const drawing = readFlatDrawing(dxf(null, `${slot}0\nSPLINE\n8\nCUT\n0\nLINE\n8\nCUT\n10\n1\n20\n1\n11\n5\n21\n1\n`));
  expect(drawing.skipped).toEqual(["SPLINE"]);
  expect(drawing.unitsKnown).toBe(false);
  expect(drawing.loose).toHaveLength(1);
});

it.each(["", "hello\nworld\n", dxf(4, "")])("rejects a file without a drawing", (file) => {
  expect(() => readFlatDrawing(file)).toThrow(DrawingError);
});
