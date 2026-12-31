"use client";

import { DrawingError, type FlatDrawing, readFlatDrawing } from "@cad-ai/parts";
import { useRef, useState } from "react";

export type OpenedDrawing = { name: string; drawing: FlatDrawing };

const maxBytes = 10 * 1024 * 1024;

export function DrawingOpener({ onOpen }: { onOpen: (opened: OpenedDrawing) => void }) {
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  async function open(file: File) {
    latest.current += 1;
    const request = latest.current;
    setError(null);
    try {
      if (file.size > maxBytes) throw new DrawingError("This file is larger than 10 MB. Open a smaller one.");
      const drawing = readFlatDrawing(await file.text());
      if (request === latest.current) onOpen({ name: file.name, drawing });
    } catch (failure) {
      if (request !== latest.current) return;
      setError(failure instanceof DrawingError ? failure.message : "This file could not be opened.");
    }
  }

  return (
    <section className="panel" aria-labelledby="open-title">
      <h2 id="open-title">Already have a drawing?</h2>
      <label className="file-button">
        <input
          type="file"
          accept=".dxf"
          aria-describedby="open-help"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void open(file);
          }}
        />
        Open a DXF file
      </label>
      <small id="open-help">See the shape, holes and fold lines. The file stays on this computer.</small>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
