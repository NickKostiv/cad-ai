import Anthropic from "@anthropic-ai/sdk";
import { loadKernel } from "@cad-ai/parts/kernel";
import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { createClaudeAssistant } from "./claudeAssistant";
import { demoAssistant } from "./demoAssistant";

const { ANTHROPIC_API_KEY, ANTHROPIC_MODEL, PORT, WEB_ORIGIN } = process.env;
const mode = ANTHROPIC_API_KEY ? "claude" : "demo";
const assistant = ANTHROPIC_API_KEY
  ? createClaudeAssistant(new Anthropic({ apiKey: ANTHROPIC_API_KEY }), ANTHROPIC_MODEL || "claude-opus-5-6")
  : demoAssistant;

const app = createApp({ assistant, mode, webOrigin: WEB_ORIGIN || "http://localhost:3100" });

serve({ fetch: app.fetch, hostname: "127.0.0.1", port: Number(PORT) || 3101 }, ({ port }) => {
  console.log(`API on http://localhost:${port}, assistant: ${mode}`);
  loadKernel().catch((error) => console.error("CAD kernel failed to load:", error));
});
