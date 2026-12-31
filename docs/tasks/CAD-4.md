# CAD-4 — Scaffold `apps/web`, `apps/api`, `packages/parts`
Status: In Review
Blocked by: CAD-3

## Goal
A running skeleton of the structure in `CLAUDE.md`, on the library choice made in CAD-3.

## Acceptance criteria
- AC1 `pnpm install`, `pnpm typecheck` and `pnpm test` pass from the root.
- AC2 `GET http://localhost:3101/health` returns `200 {"status":"ok"}`.
- AC3 `http://localhost:3100` renders a page that shows the API status.
- AC4 `packages/parts` contains the bracket from CAD-3 with its tests.
- AC5 `apps/api/.env.example` exists; no secret is in the repo.

## Out of scope
Chat, 3D preview, accounts, payments, deployment.

## Risks / open questions
None known.

## Log
- 2026-12-31: AC2, AC4 and AC5 done. AC1 passes on Linux, not yet run on the Mac. AC3 differs: the page shows the assistant mode and connection errors instead of the API status. Done before CAD-3 was closed and wider than its scope at the owner's request: chat, 3D preview, file download and a second template (shelf).
