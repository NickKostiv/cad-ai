import type { Vec2 } from "./foldedPart";

export type Bounds = { minX: number; minY: number; widthMm: number; heightMm: number };
export type DrawingHole = { path: Vec2[]; round: boolean; widthMm: number; heightMm: number };
export type FoldLine = { start: Vec2; end: Vec2; lengthMm: number };

export type FlatDrawing = {
  bounds: Bounds;
  outline: Vec2[] | null;
  holes: DrawingHole[];
  folds: FoldLine[];
  loose: Vec2[][];
  unitsKnown: boolean;
  skipped: string[];
};

type Entity = { type: string; groups: (readonly [number, string])[] };
type Curve = { points: Vec2[]; closed: boolean; round: boolean; straight: boolean; foldLayer: boolean };

const mmPerDxfUnit: Readonly<Record<string, number>> = { "1": 25.4, "2": 304.8, "4": 1, "5": 10, "6": 1000 };
const annotations = new Set(["POINT", "TEXT", "MTEXT", "DIMENSION", "LEADER", "MULTILEADER", "VIEWPORT", "ATTDEF"]);
const foldLayerName = /bend|fold|etch/i;
const joinToleranceMm = 0.05;
const maxEntities = 20000;

export class DrawingError extends Error {}

function readGroups(file: string): (readonly [number, string])[] {
  if (file.startsWith("AutoCAD Binary DXF")) {
    throw new DrawingError("This is a binary DXF. Save it as a text (ASCII) DXF and open it again.");
  }
  const lines = file.split(/\r\n|\r|\n/);
  const groups: (readonly [number, string])[] = [];
  for (let index = 0; index + 1 < lines.length; index += 2) {
    const code = Number(lines[index]);
    if (!Number.isInteger(code)) throw new DrawingError("This file does not look like a DXF drawing.");
    groups.push([code, (lines[index + 1] ?? "").trim()]);
  }
  return groups;
}

function readEntities(groups: (readonly [number, string])[]): Entity[] {
  const start = groups.findIndex(([code, value]) => code === 2 && value === "ENTITIES");
  if (start < 0) throw new DrawingError("This file does not look like a DXF drawing.");
  const entities: Entity[] = [];
  for (const group of groups.slice(start + 1)) {
    if (group[0] === 0) {
      if (group[1] === "ENDSEC") break;
      entities.push({ type: group[1], groups: [] });
    } else {
      entities.at(-1)?.groups.push(group);
    }
  }
  return entities;
}

function arcPoints(centre: Vec2, radius: number, from: number, sweep: number): Vec2[] {
  const steps = Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 24)));
  return Array.from({ length: steps + 1 }, (_, index): Vec2 => {
    const angle = from + (sweep * index) / steps;
    return [centre[0] + radius * Math.cos(angle), centre[1] + radius * Math.sin(angle)];
  });
}

function bulgePoints(start: Vec2, end: Vec2, bulge: number): Vec2[] {
  const chord = distance(start, end);
  if (bulge === 0 || chord === 0) return [start, end];
  const offset = (1 - bulge * bulge) / (4 * bulge);
  const centre: Vec2 = [
    (start[0] + end[0]) / 2 - (end[1] - start[1]) * offset,
    (start[1] + end[1]) / 2 + (end[0] - start[0]) * offset,
  ];
  const from = Math.atan2(start[1] - centre[1], start[0] - centre[0]);
  return arcPoints(centre, distance(start, centre), from, 4 * Math.atan(bulge));
}

const distance = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function toCurve({ type, groups }: Entity, scale: number): Curve | null {
  const text = (code: number) => groups.find((group) => group[0] === code)?.[1];
  const number = (code: number) => {
    const value = Number(text(code) ?? 0);
    if (!Number.isFinite(value)) throw new DrawingError("The drawing has a size that could not be read.");
    return value;
  };
  const mirrored = number(230) < 0 ? -1 : 1;
  const point = (x: number, y: number): Vec2 => [x * scale * mirrored, y * scale];
  const curve = (points: Vec2[], options: Partial<Curve> = {}): Curve => ({
    points,
    closed: false,
    round: false,
    straight: false,
    foldLayer: foldLayerName.test(text(8) ?? ""),
    ...options,
  });

  if (type === "LINE") {
    const ends: Vec2[] = [
      [number(10) * scale, number(20) * scale],
      [number(11) * scale, number(21) * scale],
    ];
    return curve(ends, { straight: true });
  }
  if (type === "CIRCLE" || type === "ARC") {
    const full = type === "CIRCLE";
    const from = full ? 0 : (number(50) * Math.PI) / 180;
    const turn = full ? 360 : (((number(51) - number(50)) % 360) + 360) % 360 || 360;
    const points = arcPoints([number(10), number(20)], number(40), from, (turn * Math.PI) / 180);
    return curve(
      points.map(([x, y]) => point(x, y)),
      { closed: full, round: full },
    );
  }
  if (type === "LWPOLYLINE") {
    const vertices: { at: Vec2; bulge: number }[] = [];
    let x = 0;
    for (const [code, value] of groups) {
      if (code === 10) x = Number(value);
      if (code === 20) vertices.push({ at: [x, Number(value)], bulge: 0 });
      const last = vertices.at(-1);
      if (code === 42 && last) last.bulge = Number(value);
    }
    const closed = (number(70) & 1) === 1;
    const points = vertices.flatMap(({ at, bulge }, index) => {
      const next = vertices[index + 1] ?? (closed ? vertices[0] : undefined);
      return next ? bulgePoints(at, next.at, bulge).slice(index === 0 ? 0 : 1) : [];
    });
    if (points.some(([px, py]) => !Number.isFinite(px) || !Number.isFinite(py))) {
      throw new DrawingError("The drawing has a size that could not be read.");
    }
    return points.length > 1
      ? curve(
          points.map(([px, py]) => point(px, py)),
          { closed },
        )
      : null;
  }
  return null;
}

function joinCurves(curves: Curve[]) {
  const loops: Curve[] = curves.filter((curve) => curve.closed);
  const open = curves.filter((curve) => !curve.closed);
  const rest: Curve[] = [];
  while (open.length > 0) {
    const first = open.shift();
    if (!first) break;
    const path = [...first.points];
    let pieces = 1;
    let closed = false;
    while (true) {
      const start = path[0];
      const end = path.at(-1);
      if (!start || !end) break;
      closed = path.length > 2 && distance(start, end) <= joinToleranceMm;
      if (closed) break;
      const index = open.findIndex(({ points }) =>
        [points[0], points.at(-1)].some((candidate) => candidate && distance(candidate, end) <= joinToleranceMm),
      );
      const next = open[index];
      const nextStart = next?.points[0];
      if (!next || !nextStart) break;
      open.splice(index, 1);
      const points = distance(nextStart, end) <= joinToleranceMm ? next.points : [...next.points].reverse();
      path.push(...points.slice(1));
      pieces += 1;
    }
    const joined = { ...first, points: path, closed, straight: first.straight && pieces === 1 };
    (closed ? loops : rest).push(joined);
  }
  return { loops, rest };
}

function boundsOf(points: readonly Vec2[]): Bounds {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, widthMm: maxX - minX, heightMm: maxY - minY };
}

const areaOf = (path: readonly Vec2[]) =>
  Math.abs(
    path.reduce((sum, [x, y], index) => {
      const [nextX, nextY] = path[(index + 1) % path.length] ?? [x, y];
      return sum + x * nextY - nextX * y;
    }, 0) / 2,
  );

export function readFlatDrawing(file: string): FlatDrawing {
  const groups = readGroups(file);
  const unitsAt = groups.findIndex(([code, value]) => code === 9 && value === "$INSUNITS");
  const scale = unitsAt < 0 ? undefined : mmPerDxfUnit[groups[unitsAt + 1]?.[1] ?? ""];
  const entities = readEntities(groups);
  if (entities.length > maxEntities) throw new DrawingError("This drawing is too large to open here.");

  const curves: Curve[] = [];
  const skipped = new Set<string>();
  for (const entity of entities) {
    if (annotations.has(entity.type) || entity.groups.some(([code, value]) => code === 67 && value === "1")) continue;
    const curve = toCurve(entity, scale ?? 1);
    if (curve) curves.push(curve);
    else skipped.add(entity.type);
  }
  if (curves.length === 0) throw new DrawingError("There are no lines in this drawing that can be shown.");

  const marked = curves.filter((curve) => curve.foldLayer && curve.straight);
  const { loops, rest } = joinCurves(curves.filter((curve) => !marked.includes(curve)));
  loops.sort((a, b) => areaOf(b.points) - areaOf(a.points));
  const [outline, ...inner] = loops;

  return {
    bounds: boundsOf(curves.flatMap((curve) => curve.points)),
    outline: outline?.points ?? null,
    holes: inner.map(({ points, round }) => {
      const { widthMm, heightMm } = boundsOf(points);
      return { path: points, round, widthMm, heightMm };
    }),
    folds: marked.flatMap(({ points: [start, end] }) =>
      start && end ? [{ start, end, lengthMm: distance(start, end) }] : [],
    ),
    loose: rest.map((curve) => curve.points),
    unitsKnown: scale !== undefined,
    skipped: [...skipped],
  };
}
