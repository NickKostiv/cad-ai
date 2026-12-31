import type { FlatPattern } from "./foldedPart";

export const demoMark = "DEMO - NOT FOR MANUFACTURING";

type Pair = readonly [number, string | number];

const number = (value: number) => Number(value.toFixed(4)).toString();

export function flatPatternDxf(flat: FlatPattern, options: { title: string; demo: boolean }): string {
  const { widthMm: w, lengthMm: l } = flat;
  const line = (layer: string, x1: number, y1: number, x2: number, y2: number): Pair[] => [
    [0, "LINE"], [8, layer], [10, number(x1)], [20, number(y1)], [30, 0], [11, number(x2)], [21, number(y2)], [31, 0],
  ];
  const text = (row: number, value: string): Pair[] => [
    [0, "TEXT"], [8, "NOTES"], [10, 0], [20, number(-8 * row)], [30, 0], [40, 5], [1, value],
  ];
  const layer = (name: string, color: number, lineType: string): Pair[] => [
    [0, "LAYER"], [2, name], [70, 0], [62, color], [6, lineType],
  ];
  const notes = [options.title, "UNITS: MM", ...(options.demo ? [demoMark] : [])];

  const pairs: Pair[] = [
    [0, "SECTION"], [2, "HEADER"],
    [9, "$ACADVER"], [1, "AC1009"],
    [9, "$INSUNITS"], [70, 4],
    [9, "$EXTMIN"], [10, 0], [20, 0], [30, 0],
    [9, "$EXTMAX"], [10, number(w)], [20, number(l)], [30, 0],
    [0, "ENDSEC"],
    [0, "SECTION"], [2, "TABLES"],
    [0, "TABLE"], [2, "LTYPE"], [70, 2],
    [0, "LTYPE"], [2, "CONTINUOUS"], [70, 0], [3, "Solid line"], [72, 65], [73, 0], [40, 0],
    [0, "LTYPE"], [2, "DASHED"], [70, 0], [3, "Dashed line"], [72, 65], [73, 2], [40, 6], [49, 4], [49, -2],
    [0, "ENDTAB"],
    [0, "TABLE"], [2, "LAYER"], [70, 3],
    ...layer("CUT", 7, "CONTINUOUS"),
    ...layer("BEND", 5, "DASHED"),
    ...layer("NOTES", 1, "CONTINUOUS"),
    [0, "ENDTAB"], [0, "ENDSEC"],
    [0, "SECTION"], [2, "ENTITIES"],
    ...line("CUT", 0, 0, w, 0),
    ...line("CUT", w, 0, w, l),
    ...line("CUT", w, l, 0, l),
    ...line("CUT", 0, l, 0, 0),
    ...flat.holes.flatMap((hole): Pair[] => [
      [0, "CIRCLE"], [8, "CUT"], [10, number(hole.xMm)], [20, number(hole.yMm)], [30, 0], [40, number(hole.diameterMm / 2)],
    ]),
    ...flat.bendLinesMm.flatMap((y) => line("BEND", 0, y, w, y)),
    ...notes.flatMap((value, index) => text(index + 1, value)),
    [0, "ENDSEC"], [0, "EOF"],
  ];

  return pairs.map(([code, value]) => `${code}\r\n${value}\r\n`).join("");
}
