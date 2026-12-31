# cad-ai (working name)

Web app that turns a plain-language description into a sheet-metal part a supplier can laser-cut and fold. For people with no engineering knowledge.

Read first:

- [CONTEXT.md](CONTEXT.md) — idea, people, audience, principles
- [AGENT_SPEC.md](AGENT_SPEC.md) — assistant behaviour contract
- [docs/tasks/README.md](docs/tasks/README.md) — backlog

## Current state

First MVP version: chat → form → confirmed build → 3D preview → demo DXF and STEP. Two templates: `l-bracket` and `wall-shelf`. Update this section after every task that changes it.

- Without `ANTHROPIC_API_KEY` the chat uses a keyword matcher (`apps/api/src/demoAssistant.ts`), and the UI says so. The Claude path is tested only against a stubbed stream, not the real API.
- Every supplier limit is `null` in `packages/parts/src/supplier.ts`, so every export is a marked demo. The K-factor 0.44 is a demo value.
- The visual design is a placeholder until Adam's. Colours and type are tokens at the top of `apps/web/src/app/globals.css`.
- CAD library: `replicad` (MIT) on `replicad-opencascadejs` (LGPL-2.1-only), running in Node. No Python service is needed for the current templates. DXF is written by our own code in `packages/parts/src/dxf.ts`.
- TypeScript stays on 6.0 because `eslint-config-next` 16 does not accept 7.
- "Open a DXF file" shows the outline, holes and fold lines of a flat drawing. It is parsed in the browser by `packages/parts/src/drawing.ts`. Fold lines are recognised only by a layer name with bend, fold or etch. Splines, ellipses, blocks and old-style polylines are not drawn, and the UI says so. There is no 3D from a DXF, because the file has no bend angles.
- The public site is a static export on Firebase Hosting (free Spark plan). There, a web worker runs the API code in the browser with keyword matching (`apps/web/src/lib/api.worker.ts`). Claude needs a server, so it works only with `apps/api` running.
- The Vercel site (root directory `apps/web`) serves the API under `/api` and asks for a password (`SITE_PASSWORD`, user `cad-ai`). Files ending in `.server.ts` exist only in that build. Claude turns on there once `ANTHROPIC_API_KEY` is set in Vercel and the site is redeployed.

## Decided

- **Use case** (Adam, 2026-12-30): an average consumer produces items for home, car or anything else, made by laser cutting, folding and welding through a supplier.
- **Front-end design is Adam's** (Adam, 2026-12-30).
- **Web app** (owner, 2026-12-31): the docs and agents target the web. Adam is not convinced an app is the right form and is researching, so the core stays independent of the UI.

## Proposed defaults

Chosen while setting up the repo. Not confirmed by the owner or Adam; the owner may override any of them.

- Geometry is built by deterministic code from templates, never by the LLM.
- One or two templates first (bracket, shelf). No welding, no vehicle parts, no load-bearing use in the MVP.
- Orders reach the supplier by hand; no supplier integration.
- UI and assistant in English, since the first customers are in the UK.
- Claude through the Messages API on our own backend. The key lives only in `apps/api/.env`.
- Tasks live in `docs/tasks/`, not in Jira.

## Open decisions

- First product and first business (CAD-1).
- Supplier and its limits (CAD-2).
- Web app, MCP server or both. An MCP server would be a thin client of the same core.
- Responsibility for a part that fails; needs the owner, Adam and a lawyer before the first paid order.
- Accounts, payments, storage.
- Product name.

## Structure

pnpm monorepo, Node 22, TypeScript.

| Path | What |
|------|------|
| `apps/web` | `@cad-ai/web` — Next.js App Router, React, 3D preview with three.js |
| `apps/api` | `@cad-ai/api` — Hono, `@anthropic-ai/sdk`: chat over SSE, validation, file export |
| `packages/parts` | `@cad-ai/parts` — templates, parameter schemas, validation rules, geometry, DXF / STEP export. No UI, no network, no AI |
| `apps/mcp` | later, only if decided |

Check current library versions and docs before adding a dependency; do not rely on memory.

## API contract

- `GET /health` → `200 {"status":"ok"}`
- `POST /chat`, body `{ "messages": [{ "role", "content" }] }`, SSE. Optional `current` carries the edited form. Events: `delta` (0..n) → `part_proposal` (0..1) → `done`; `error` ends the stream. Questions to the user come as `delta` text. `part_proposal`: `{ "templateId", "material", "params", "convertedFrom", "missing" }`, sizes in mm. It is a proposal, never geometry.
- `GET /assistant` → `{ "mode": "claude" | "demo" }`
- `POST /parts/build`, body `{ "templateId", "material", "params" }`, sent only after the user confirms → preview mesh, dimensions and validation results.
- `POST /parts/export`, same body plus `"format": "dxf" | "step"` and `"demo"` → file, or `422` with the failed rules. While any limit has no source, only `"demo": true` gives a file, and the file is marked.
- Types for all of these: `packages/parts/src/api.ts`.

## Commands

```sh
pnpm install
pnpm api        # http://localhost:3101
pnpm web        # http://localhost:3100
pnpm typecheck
pnpm test
pnpm --filter @cad-ai/web lint
```

Ports 3001 and 8081 belong to the Rhythm project; never use or kill them from here.

## Agents

Subagents live in `.claude/agents/`. A plain `claude` in this folder starts as `orchestrator`.

| Agent | Role | Edits code | Model |
|-------|------|------------|-------|
| `orchestrator` | Reads a task, briefs the others, reports what is verified | one-liners only | opus |
| `ux-researcher` | Competitor and UX research with sources | report only | opus |
| `designer` | Turns Adam's design into a build-ready spec, fills missing states, reviews the build | no | opus |
| `fe-developer` | `apps/web` | yes | sonnet, orchestrator picks per task |
| `be-developer` | `apps/api`, `packages/parts` | yes | opus |
| `ai-developer` | System prompt, tool definitions, model params | yes | opus |
| `code-reviewer` | Independent review of the diff, score 1–10 | no | opus |
| `qa-tester` | Runs the change: API, exported files, browser | no | sonnet |
| `product-manager` | Runs scenarios against `/chat`, grades by `AGENT_SPEC.md` | no | sonnet |

Order: `designer` spec (UI tasks only) → developer → `code-reviewer` → `qa-tester` (plus `designer` review if there was a spec). Answer-behaviour tasks loop `product-manager` ↔ `ai-developer`.

Shared rules:

- A report is a claim until it shows evidence. "Verified" means executed in that session. `PARTIAL` and `BLOCKED` are not a pass.
- Only `orchestrator` starts, restarts and stops dev servers, and only on ports 3100 and 3101.
- Only `orchestrator` writes to `docs/tasks/`.
- Runs against `/chat` spend real Anthropic API tokens. State the number of runs first.
- No agent orders, pays, or contacts a supplier, a business or Adam.
- A passing file check does not mean a part can be manufactured. Only the supplier can confirm that.

## Git

- Commit only when the owner asks. Then run `git add` by path and `git commit` yourself.
- Never `git push`. The owner pushes.
- No `Co-Authored-By: Claude` trailer and no other AI attribution. Conventional Commits subject plus optional bullets.
- Never `git add -A` or `git add .`.

## Conventions

- `apps/web`: kebab-case files, `@/` alias, named exports except where Next.js requires a default. Server components by default; `"use client"` only where needed.
- `apps/api`, `packages/parts`: camelCase files named by content.
- Millimetres everywhere in code; field names carry the unit (`widthMm`).
- No code comments, one line at most when critical. No `any`, casts or `@ts-ignore`.
- Code, docs and UI in English. The orchestrator talks to the owner in Ukrainian.
