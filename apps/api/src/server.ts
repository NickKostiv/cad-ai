import { loadKernel } from "@cad-ai/parts/kernel";
import { serve } from "@hono/node-server";
import { createAppFromEnv } from "./index";

const { ANTHROPIC_API_KEY, PORT } = process.env;
const app = createAppFromEnv(process.env);

serve({ fetch: app.fetch, hostname: "127.0.0.1", port: Number(PORT) || 3101 }, ({ port }) => {
  console.log(`API on http://localhost:${port}, assistant: ${ANTHROPIC_API_KEY ? "claude" : "demo"}`);
  loadKernel().catch((error) => console.error("CAD kernel failed to load:", error));
});
