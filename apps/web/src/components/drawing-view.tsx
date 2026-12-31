import type { FlatDrawing, Vec2 } from "@cad-ai/parts";

const size = (value: number) => value.toFixed(1);

export function DrawingView({ drawing }: { drawing: FlatDrawing }) {
  const { bounds, outline, holes, folds, loose } = drawing;
  const width = Math.max(bounds.widthMm, 0.1);
  const height = Math.max(bounds.heightMm, 0.1);
  const place = ([x, y]: Vec2) => `${x - bounds.minX} ${height - (y - bounds.minY)}`;
  const path = (points: readonly Vec2[], close: boolean) => `M${points.map(place).join("L")}${close ? "Z" : ""}`;
  const shape = [outline, ...holes.map((hole) => hole.path)]
    .flatMap((loop) => (loop ? [path(loop, true)] : []))
    .join("");

  return (
    <div className="drawing" style={{ "--ratio": width / height }}>
      <p className="drawing-width">{size(bounds.widthMm)} mm</p>
      <p className="drawing-height">{size(bounds.heightMm)} mm</p>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Flat drawing, ${size(bounds.widthMm)} by ${size(bounds.heightMm)} mm, ${holes.length} holes, ${folds.length} fold lines.`}
      >
        <path className="sheet" d={shape} fillRule="evenodd" />
        {loose.map((points, index) => (
          <path key={index} className="loose" d={path(points, false)} />
        ))}
        {folds.map(({ start, end }, index) => (
          <path key={index} className="fold" d={path([start, end], false)} />
        ))}
      </svg>
      {folds.map(({ start, end }, index) => {
        const along = index % 2 === 0 ? 0.4 : 0.6;
        const x = start[0] + (end[0] - start[0]) * along;
        const y = start[1] + (end[1] - start[1]) * along;
        return (
          <span
            key={index}
            className="fold-label"
            aria-hidden="true"
            style={{
              left: `${((x - bounds.minX) / width) * 100}%`,
              top: `${(1 - (y - bounds.minY) / height) * 100}%`,
            }}
          >
            {index + 1}
          </span>
        );
      })}
    </div>
  );
}
