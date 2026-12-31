import type { DrawingHole } from "@cad-ai/parts";
import type { OpenedDrawing } from "./drawing-opener";

const size = (value: number) => value.toFixed(1);

function countHoles(holes: readonly DrawingHole[]) {
  const counts = new Map<string, number>();
  for (const { round, widthMm, heightMm } of holes) {
    const label = round ? `Round, ${size(widthMm)} mm` : `Shaped, ${size(widthMm)} × ${size(heightMm)} mm`;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts];
}

export function DrawingSummary({ opened, onClose }: { opened: OpenedDrawing; onClose: () => void }) {
  const { name, drawing } = opened;
  const notes = [
    !drawing.unitsKnown && "The file does not say its units, so sizes are read as millimetres.",
    !drawing.outline && "No closed outline was found.",
    drawing.outline && drawing.loose.length > 0 && `${drawing.loose.length} lines do not join into a closed shape.`,
    drawing.skipped.length > 0 &&
      `Some shapes are not shown: ${drawing.skipped.join(", ").toLowerCase()}. The real size may differ.`,
  ].filter((note) => note !== false && note !== null);

  return (
    <div className="result">
      <section aria-labelledby="drawing-title">
        <h2 id="drawing-title">{name}</h2>
        <p>
          Flat sheet {size(drawing.bounds.widthMm)} × {size(drawing.bounds.heightMm)} mm. A flat drawing does not say
          how far or which way each fold bends, so there is no 3D view.
        </p>
        {notes.map((note) => (
          <p key={note} className="error">
            {note}
          </p>
        ))}
        <div>
          <button type="button" className="secondary" onClick={onClose}>
            Close the drawing
          </button>
        </div>
      </section>

      <section aria-labelledby="features-title">
        <h2 id="features-title">Folds and holes</h2>
        {drawing.folds.length + drawing.holes.length === 0 && <p>None found.</p>}
        {drawing.folds.length > 0 && (
          <p>Fold lines are found by their layer name. Check them with whoever made the file.</p>
        )}
        <ul className="checks">
          {drawing.folds.map((fold, index) => (
            <li key={index}>
              <span>Fold line {index + 1}</span>
              <strong>{size(fold.lengthMm)} mm</strong>
            </li>
          ))}
          {countHoles(drawing.holes).map(([label, count]) => (
            <li key={label}>
              <span>{label}</span>
              <strong>{count === 1 ? "1 hole" : `${count} holes`}</strong>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
