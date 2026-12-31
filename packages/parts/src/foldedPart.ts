export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];

export type Hole = {
  segment: number;
  xMm: number;
  alongMm: number;
  diameterMm: number;
};

export type FoldedPart = {
  widthMm: number;
  thicknessMm: number;
  innerRadiusMm: number;
  segmentsMm: number[];
  holes: Hole[];
};

export type SegmentFrame = {
  start: Vec2;
  end: Vec2;
  direction: Vec2;
  inward: Vec2;
  lengthMm: number;
};

export type FlatPattern = {
  widthMm: number;
  lengthMm: number;
  bendAllowanceMm: number;
  bendLinesMm: number[];
  holes: { xMm: number; yMm: number; diameterMm: number }[];
};

const move = (point: Vec2, direction: Vec2, distance: number): Vec2 => [
  point[0] + direction[0] * distance,
  point[1] + direction[1] * distance,
];

export const outerRadiusMm = (part: FoldedPart) => part.innerRadiusMm + part.thicknessMm;

export function segmentFrames(part: FoldedPart): SegmentFrame[] {
  const radius = outerRadiusMm(part);
  const first = part.segmentsMm[0] ?? 0;
  let start: Vec2 = [0, first + (part.segmentsMm.length > 1 ? radius : 0)];
  let direction: Vec2 = [0, -1];
  let inward: Vec2 = [1, 0];

  return part.segmentsMm.map((lengthMm) => {
    const end = move(start, direction, lengthMm);
    const frame = { start, end, direction, inward, lengthMm };
    start = move(move(end, inward, radius), direction, radius);
    [direction, inward] = [inward, [-direction[0], -direction[1]]];
    return frame;
  });
}

export function flatPattern(part: FoldedPart, kFactor: number): FlatPattern {
  const bendAllowanceMm = (Math.PI / 2) * (part.innerRadiusMm + kFactor * part.thicknessMm);
  const bendCount = Math.max(part.segmentsMm.length - 1, 0);
  const offsets: number[] = [];
  let offset = 0;
  for (const length of part.segmentsMm) {
    offsets.push(offset);
    offset += length + bendAllowanceMm;
  }

  return {
    widthMm: part.widthMm,
    lengthMm: offset - bendAllowanceMm,
    bendAllowanceMm,
    bendLinesMm: offsets.slice(1, bendCount + 1).map((start) => start - bendAllowanceMm / 2),
    holes: part.holes.map((hole) => ({
      xMm: hole.xMm,
      yMm: (offsets[hole.segment] ?? 0) + hole.alongMm,
      diameterMm: hole.diameterMm,
    })),
  };
}
