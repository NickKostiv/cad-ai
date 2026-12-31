import { draw, exportSTEP, isShape3D, makeCylinder, setOC, type Shape3D } from "replicad";
import opencascade from "replicad-opencascadejs";
import { demoMark } from "./dxf";
import { type FoldedPart, outerRadiusMm, segmentFrames, type Vec2 } from "./foldedPart";

export type PreviewMesh = { vertices: number[]; normals: number[]; triangles: number[]; edges: number[] };

let loading: Promise<void> | undefined;

export function loadKernel(): Promise<void> {
  loading ??= (async () => {
    setOC(await opencascade());
  })().catch((error) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

const add = (a: Vec2, b: Vec2, scale: number): [number, number] => [a[0] + b[0] * scale, a[1] + b[1] * scale];

export function buildSolid(part: FoldedPart): Shape3D {
  const frames = segmentFrames(part);
  const first = frames[0];
  if (!first) throw new Error("A folded part needs at least one segment");
  const outer = outerRadiusMm(part);
  const diagonal = Math.SQRT1_2;

  const pen = draw([...first.start]);
  frames.forEach((frame, index) => {
    pen.lineTo([...frame.end]);
    const next = frames[index + 1];
    if (!next) return;
    const centre = add(frame.end, frame.inward, outer);
    const middle = add(add(centre, frame.inward, -outer * diagonal), frame.direction, outer * diagonal);
    pen.threePointsArcTo([...next.start], middle);
  });
  const last = frames.at(-1) ?? first;
  pen.lineTo(add(last.end, last.inward, part.thicknessMm));
  for (const [index, frame] of [...frames.entries()].reverse()) {
    pen.lineTo(add(frame.start, frame.inward, part.thicknessMm));
    const previous = frames[index - 1];
    if (!previous) continue;
    const centre = add(previous.end, previous.inward, outer);
    const middle = add(
      add(centre, previous.inward, -part.innerRadiusMm * diagonal),
      previous.direction,
      part.innerRadiusMm * diagonal,
    );
    pen.threePointsArcTo(add(previous.end, previous.inward, part.thicknessMm), middle);
  }

  const extruded = pen.close().sketchOnPlane("YZ").extrude(part.widthMm);
  if (!isShape3D(extruded)) throw new Error("The profile did not produce a solid");
  let solid: Shape3D = extruded;
  for (const hole of part.holes) {
    const frame = frames[hole.segment];
    if (!frame) throw new Error("A hole refers to a missing segment");
    const [y, z] = add(add(frame.start, frame.direction, hole.alongMm), frame.inward, -1);
    solid = solid.cut(
      makeCylinder(hole.diameterMm / 2, part.thicknessMm + 2, [hole.xMm, y, z], [0, frame.inward[0], frame.inward[1]]),
    );
  }
  return solid;
}

export function previewMesh(solid: Shape3D): PreviewMesh {
  const quality = { tolerance: 0.1, angularTolerance: 0.2 };
  const { vertices, normals, triangles } = solid.mesh(quality);
  return { vertices, normals, triangles, edges: solid.meshEdges(quality).lines };
}

export async function stepFile(solid: Shape3D, options: { title: string; demo: boolean }): Promise<string> {
  const name = options.demo ? `${options.title} (${demoMark})` : options.title;
  return exportSTEP([{ shape: solid, name }], { unit: "MM", modelUnit: "MM" }).text();
}
