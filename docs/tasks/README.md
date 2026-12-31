# Tasks

Local replacement for Jira. One file per task: `CAD-<N>.md`. Statuses: `To Do`, `In Progress`, `In Review`, `Done`. Only the owner sets `Done`.

| Key | Title | Status | Blocked by |
|-----|-------|--------|------------|
| CAD-1 | Get the first real product from Adam | To Do | Adam |
| CAD-2 | Choose the supplier and collect its manufacturing limits | To Do | Adam, owner |
| CAD-3 | Spike: one bracket from parameters to DXF and STEP | In Review | none |
| CAD-4 | Scaffold `apps/web`, `apps/api`, `packages/parts` | In Review | CAD-3 |

## Template

```
# CAD-N — <title>
Status: To Do
Blocked by: <keys or none>

## Goal
## Acceptance criteria
- AC1 ...
## Out of scope
## Risks / open questions
## Log
```
