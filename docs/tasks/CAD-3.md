# CAD-3 — Spike: one bracket from parameters to DXF and STEP
Status: In Review
Blocked by: none

## Goal
Find out whether TypeScript can produce files a supplier could use, before building any UI.

## Acceptance criteria
- AC1 An L-bracket with two holes is built from width, two leg lengths, thickness, inner bend radius and hole diameter.
- AC2 A flat-pattern DXF is written, with bend lines on a separate layer.
- AC3 A STEP file of the folded part is written, or the blocker is named with evidence.
- AC4 Tests compare the outer size, the hole positions and the flat length with values worked out by hand in the test file.
- AC5 Both files open in an independent viewer; the owner confirms it.
- AC6 The library choice and its licence are recorded in `CLAUDE.md`.

## Out of scope
UI, AI, supplier limits. The bend allowance is an input marked as a demo value.

## Risks / open questions
STEP needs a CAD kernel. OpenCascade-based JavaScript libraries are the first candidates; a Python service with CadQuery is the fallback. Neither has been tried here.

## Log
- 2026-12-31: AC1–AC4 and AC6 done in `packages/parts`, with tests. AC5 is open: the owner still has to open both files in an independent viewer. The DXF also passes the `ezdxf` audit.
