import Anthropic from "@anthropic-ai/sdk";
import { expect, it } from "vitest";
import type { AssistantEvent } from "../src/assistant";
import { createClaudeAssistant } from "../src/claudeAssistant";

function clientReplying(stopReason: string) {
  const input = { templateId: "l-bracket", material: null, sizes: [{ key: "widthMm", value: 2, unit: "in" }] };
  const events = [
    { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "test", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "How tall?" } },
    { type: "content_block_stop", index: 0 },
    { type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "toolu_1", name: "propose_part", input: {} } },
    { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } },
    { type: "content_block_stop", index: 1 },
    { type: "message_delta", delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 5 } },
    { type: "message_stop" },
  ];
  const body = events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join("");
  return new Anthropic({
    apiKey: "test",
    maxRetries: 0,
    fetch: async () => new Response(body, { headers: { "Content-Type": "text/event-stream" } }),
  });
}

async function run(stopReason: string) {
  const assistant = createClaudeAssistant(clientReplying(stopReason), "test");
  const events: AssistantEvent[] = [];
  const messages = [{ role: "user" as const, content: "A bracket 2 inches wide" }];
  for await (const event of assistant({ messages, current: null, signal: new AbortController().signal })) events.push(event);
  return events;
}

it("streams the text and turns the tool call into a proposal in mm", async () => {
  const events = await run("tool_use");
  expect(events[0]).toEqual({ event: "delta", data: { text: "How tall?" } });
  expect(events[1]).toMatchObject({
    event: "part_proposal",
    data: { params: { widthMm: 50.8 }, convertedFrom: { widthMm: "2 in" }, material: null },
  });
});

it.each(["refusal", "max_tokens"])("proposes nothing when the reply stops with %s", async (stopReason) => {
  await expect(run(stopReason)).rejects.toThrow();
});
