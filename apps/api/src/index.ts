import Anthropic from "@anthropic-ai/sdk";
import { createApp } from "./app";
import { createClaudeAssistant } from "./claudeAssistant";
import { demoAssistant } from "./demoAssistant";

export function createAppFromEnv(env: Readonly<Record<string, string | undefined>>) {
  const { ANTHROPIC_API_KEY: apiKey, ANTHROPIC_MODEL: model, WEB_ORIGIN: webOrigin } = env;
  return createApp({
    assistant: apiKey ? createClaudeAssistant(new Anthropic({ apiKey }), model || "claude-opus-5-6") : demoAssistant,
    mode: apiKey ? "claude" : "demo",
    webOrigin: webOrigin || "http://localhost:3100",
  });
}
