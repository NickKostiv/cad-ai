# cad-ai (working name)

Web app that lets a person with no engineering knowledge describe a sheet-metal item and get a part a supplier can laser-cut and fold.

Status: first MVP version. Exported files are demos, not for manufacturing. Details are in [CLAUDE.md](CLAUDE.md).

```sh
pnpm install
pnpm api    # http://localhost:3101
pnpm web    # http://localhost:3100, in a second terminal
```

To use Claude in the chat, copy `apps/api/.env.example` to `apps/api/.env`, add `ANTHROPIC_API_KEY` and restart the API. Without a key the chat uses simple keyword matching.

## Deploy

The public site is a static export on Firebase Hosting.

```sh
pnpm --filter @cad-ai/web build
npx firebase-tools@latest deploy --only hosting
```

## Agents

```sh
claude    # opens as the orchestrator agent, see .claude/settings.json
```
