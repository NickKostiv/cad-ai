"use client";

import type { BuildResult } from "@cad-ai/parts";
import { useState } from "react";
import { downloadPart, type PartRequest } from "@/lib/api";

const statusText = { pass: "Fits", fail: "Does not fit", unchecked: "Not checked" } as const;

const files = [
  { format: "dxf", label: "Download DXF", hint: "Flat shape for the laser cutter, with fold lines" },
  { format: "step", label: "Download STEP", hint: "Folded 3D part for the workshop" },
] as const;

type Props = { title: string; request: PartRequest; result: BuildResult; outdated: boolean };

export function ResultPanel({ title, request, result, outdated }: Props) {
  const [downloading, setDownloading] = useState<"dxf" | "step" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function download(format: "dxf" | "step") {
    setDownloading(format);
    setError(null);
    try {
      await downloadPart(request, format);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The download failed. Please try again.");
    } finally {
      setDownloading(null);
    }
  }

  return (
    <div className="result">
      <section aria-labelledby="files-title">
        <h2 id="files-title">{title}</h2>
        <p>
          Cut from a flat sheet of {result.flat.widthMm.toFixed(1)} × {result.flat.lengthMm.toFixed(1)} mm. The length
          uses a demo value for how much the metal stretches when folded.
        </p>
        <ul className="files">
          {files.map(({ format, label, hint }) => (
            <li key={format}>
              <button type="button" disabled={outdated || downloading !== null} onClick={() => void download(format)}>
                {downloading === format ? "Preparing…" : label}
              </button>
              <small>{hint}</small>
            </li>
          ))}
        </ul>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>

      <section aria-labelledby="checks-title">
        <h2 id="checks-title">Workshop checks</h2>
        <p>No supplier has confirmed these limits yet. This tool does not check how much weight a part can hold.</p>
        <ul className="checks">
          {result.checks.map((check) => (
            <li key={check.id} data-status={check.status}>
              <span>{check.label}</span>
              <strong title={check.message}>{statusText[check.status]}</strong>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
