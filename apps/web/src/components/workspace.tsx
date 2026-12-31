"use client";

import { type BuildResult, findTemplate, type Issue, type MaterialId, type PartProposal } from "@cad-ai/parts";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { buildPart, type CurrentForm, type PartRequest, RejectedError } from "@/lib/api";
import { ChatPanel } from "./chat-panel";
import { DrawingOpener, type OpenedDrawing } from "./drawing-opener";
import { DrawingSummary } from "./drawing-summary";
import { DrawingView } from "./drawing-view";
import { type Draft, PartForm } from "./part-form";
import { ResultPanel } from "./result-panel";

const PartViewer = dynamic(() => import("./part-viewer").then((module) => module.PartViewer), {
  ssr: false,
  loading: () => <p className="viewer-message">Loading the 3D view…</p>,
});

type Built = { id: number; request: PartRequest; result: BuildResult };

const numbersOf = (values: Draft["values"]) =>
  Object.fromEntries(
    Object.entries(values)
      .filter(([, text]) => text.trim() !== "" && Number.isFinite(Number(text)))
      .map(([key, text]) => [key, Number(text)]),
  );

const sameRequest = (a: PartRequest, b: CurrentForm) =>
  a.templateId === b.templateId &&
  a.material === b.material &&
  Object.keys(a.params).length === Object.keys(b.params).length &&
  Object.entries(a.params).every(([key, value]) => b.params[key] === value);

export function Workspace() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [building, setBuilding] = useState(false);
  const [built, setBuilt] = useState<Built | null>(null);
  const [opened, setOpened] = useState<OpenedDrawing | null>(null);
  const pending = useRef<AbortController | null>(null);
  const buildCount = useRef(0);

  useEffect(() => () => pending.current?.abort(), []);

  const current: CurrentForm | null = draft && {
    templateId: draft.templateId,
    material: draft.material,
    params: numbersOf(draft.values),
  };

  const changeDraft = useCallback((next: Draft) => {
    pending.current?.abort();
    setBuilding(false);
    setDraft(next);
    setIssues([]);
    setError(null);
  }, []);

  const applyProposal = useCallback(
    (proposal: PartProposal) =>
      changeDraft({
        templateId: proposal.templateId,
        material: proposal.material,
        values: Object.fromEntries(Object.entries(proposal.params).map(([key, value]) => [key, String(value)])),
        convertedFrom: proposal.convertedFrom,
      }),
    [changeDraft],
  );

  async function build(material: MaterialId) {
    if (!current) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const request = { ...current, material };
    setBuilding(true);
    setIssues([]);
    setError(null);
    try {
      const result = await buildPart(request, controller.signal);
      if (controller.signal.aborted) return;
      buildCount.current += 1;
      setOpened(null);
      setBuilt({ id: buildCount.current, request, result });
    } catch (failure) {
      if (controller.signal.aborted) return;
      setIssues(failure instanceof RejectedError ? failure.rejection.issues : []);
      setError(failure instanceof Error ? failure.message : "Something went wrong. Please try again.");
    } finally {
      if (pending.current === controller) setBuilding(false);
    }
  }

  const outdated = Boolean(built && (!current || !sameRequest(built.request, current)));

  return (
    <div className="workspace">
      <header className="topbar">
        <h1>cad-ai</h1>
        <p>Describe a metal part. Check the sizes. Get the files.</p>
      </header>

      <main className="columns">
        <div className="controls">
          <ChatPanel current={current} onProposal={applyProposal} />
          <PartForm draft={draft} issues={issues} error={error} building={building} onChange={changeDraft} onConfirm={build} />
          <DrawingOpener onOpen={setOpened} />
        </div>

        <section className="preview" aria-label="Part preview">
          <div className="viewer">
            {opened ? (
              <DrawingView drawing={opened.drawing} />
            ) : built ? (
              <>
                <PartViewer viewKey={built.id} mesh={built.result.mesh} dimensions={built.result.dimensions} />
                <p className="demo-mark">Demo, not for manufacturing</p>
                {outdated && <p className="outdated">Sizes changed. Confirm them to update the part.</p>}
              </>
            ) : (
              <p className="viewer-message">Your part appears here after you confirm the sizes.</p>
            )}
          </div>
          {opened && <DrawingSummary opened={opened} onClose={() => setOpened(null)} />}
          {built && !opened && (
            <ResultPanel
              title={findTemplate(built.request.templateId)?.name ?? "Part"}
              request={built.request}
              result={built.result}
              outdated={outdated}
            />
          )}
        </section>
      </main>
    </div>
  );
}
