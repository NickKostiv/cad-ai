"use client";

import { findTemplate, type Issue, type MaterialId, materials, templates } from "@cad-ai/parts";
import type { FormEvent } from "react";

export type Draft = {
  templateId: string;
  material: MaterialId | null;
  values: Record<string, string>;
  convertedFrom: Record<string, string>;
};

type Props = {
  draft: Draft | null;
  issues: Issue[];
  error: string | null;
  building: boolean;
  onChange: (draft: Draft) => void;
  onConfirm: (material: MaterialId) => void;
};

export function PartForm({ draft, issues, error, building, onChange, onConfirm }: Props) {
  const template = draft && findTemplate(draft.templateId);

  const picker = (
    <fieldset className="choices">
      <legend>Kind of part</legend>
      {templates.map((item) => (
        <label key={item.id}>
          <input
            type="radio"
            name="template"
            checked={draft?.templateId === item.id}
            onChange={() =>
              onChange({ templateId: item.id, material: draft?.material ?? null, values: {}, convertedFrom: {} })
            }
          />
          <span>
            <strong>{item.name}</strong>
            <small>{item.description}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );

  if (!draft || !template) {
    return (
      <section className="panel" aria-labelledby="form-title">
        <h2 id="form-title">Or start from a part</h2>
        {picker}
      </section>
    );
  }

  const fields = Object.entries(template.fields);
  const empty = fields.filter(([key]) => !draft.values[key]?.trim());

  const setValue = (key: string, value: string) => {
    const convertedFrom = { ...draft.convertedFrom };
    delete convertedFrom[key];
    onChange({ ...draft, convertedFrom, values: { ...draft.values, [key]: value } });
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    if (draft?.material && !building) onConfirm(draft.material);
  }

  return (
    <section className="panel" aria-labelledby="form-title">
      <h2 id="form-title">Check the sizes</h2>
      <form onSubmit={submit}>
        {picker}

        <fieldset className="choices">
          <legend>Material</legend>
          {materials.map((material) => (
            <label key={material.id}>
              <input
                type="radio"
                name="material"
                required
                checked={draft.material === material.id}
                onChange={() => onChange({ ...draft, material: material.id })}
              />
              <span>
                <strong>{material.name}</strong>
                <small>{material.hint}</small>
              </span>
            </label>
          ))}
        </fieldset>

        {empty.length > 0 && (
          <p className="note">
            {empty.length === 1 ? "1 size is" : `${empty.length} sizes are`} still empty.{" "}
            <button
              type="button"
              className="link"
              onClick={() =>
                onChange({
                  ...draft,
                  values: {
                    ...draft.values,
                    ...Object.fromEntries(empty.map(([key, field]) => [key, String(field.suggested)])),
                  },
                })
              }
            >
              Fill in our suggestions
            </button>
          </p>
        )}

        <div className="sizes">
          {fields.map(([key, field]) => {
            const issue = issues.find((item) => item.key === key);
            const converted = draft.convertedFrom[key];
            const describedBy = `${key}-help${issue ? ` ${key}-issue` : ""}`;
            const shared = {
              id: key,
              required: true,
              value: draft.values[key] ?? "",
              "aria-describedby": describedBy,
              "aria-invalid": Boolean(issue),
            };
            return (
              <div className="size" key={key}>
                <label htmlFor={key}>{field.label}</label>
                <span className="amount">
                  {field.options ? (
                    <select {...shared} onChange={(event) => setValue(key, event.target.value)}>
                      <option value="">Choose</option>
                      {field.options.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                      {draft.values[key] && !field.options.includes(Number(draft.values[key])) && (
                        <option value={draft.values[key]}>{draft.values[key]}</option>
                      )}
                    </select>
                  ) : (
                    <input
                      {...shared}
                      type="number"
                      inputMode="decimal"
                      step="any"
                      placeholder={`e.g. ${field.suggested}`}
                      onChange={(event) => setValue(key, event.target.value)}
                    />
                  )}
                  mm
                </span>
                <small id={`${key}-help`}>
                  {converted ? `You said ${converted}. ` : ""}
                  {field.help}
                </small>
                {issue && (
                  <small id={`${key}-issue`} className="error">
                    {issue.message}
                  </small>
                )}
              </div>
            );
          })}
        </div>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={building}>
          {building ? "Building the part…" : "Confirm sizes and show the part"}
        </button>
      </form>
    </section>
  );
}
