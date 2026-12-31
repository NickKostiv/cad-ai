import Anthropic from "@anthropic-ai/sdk";
import { createProposal, isMaterialId, materials, templates, units } from "@cad-ai/parts";
import { z } from "zod";
import { type Assistant, AssistantError, type ChatInput } from "./assistant";
import { systemPrompt } from "./prompt";

const fieldKeys = [...new Set(templates.flatMap((template) => Object.keys(template.fields)))];

const proposePart: Anthropic.Beta.BetaTool = {
  name: "propose_part",
  description:
    "Fill the form next to the chat with the template, material and sizes the person stated. It does not build anything. Leave out every size the person did not state.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["templateId", "material", "sizes"],
    properties: {
      templateId: { type: "string", enum: templates.map((template) => template.id) },
      material: { anyOf: [{ type: "string", enum: materials.map((material) => material.id) }, { type: "null" }] },
      sizes: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["key", "value", "unit"],
          properties: {
            key: { type: "string", enum: fieldKeys },
            value: { type: "number" },
            unit: { type: "string", enum: [...units] },
          },
        },
      },
    },
  },
};

const proposalInput = z.object({
  templateId: z.string(),
  material: z.string().nullable(),
  sizes: z.array(z.object({ key: z.string(), value: z.number(), unit: z.enum(["mm", "cm", "m", "in"]) })),
});

function toApiMessages({ messages, current }: ChatInput): Anthropic.Beta.BetaMessageParam[] {
  return messages.map((message, index) => {
    if (!current || index < messages.length - 1) return message;
    const form = `Current state of the form, in mm: ${JSON.stringify(current)}`;
    return { role: message.role, content: [{ type: "text", text: message.content }, { type: "text", text: form }] };
  });
}

export function createClaudeAssistant(client: Anthropic, model: string): Assistant {
  return async function* (input) {
    const stream = client.beta.messages.stream(
      {
        model,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        system: systemPrompt,
        tools: [proposePart],
        messages: toApiMessages(input),
      },
      { signal: input.signal },
    );

    let hasText = false;
    for await (const event of stream) {
      if (event.type !== "content_block_delta" || event.delta.type !== "text_delta") continue;
      hasText = true;
      yield { event: "delta", data: { text: event.delta.text } };
    }

    const message = await stream.finalMessage();
    if (message.stop_reason === "refusal") throw new AssistantError("I can't help with that request.");
    if (message.stop_reason !== "tool_use" && message.stop_reason !== "end_turn") {
      throw new AssistantError("The reply was cut off. Please try again.");
    }
    const call = message.content.find((block) => block.type === "tool_use");
    if (!call) return;
    const parsed = proposalInput.safeParse(call.input);
    const material = parsed.data?.material ?? null;
    const proposal =
      parsed.success && createProposal(parsed.data.templateId, isMaterialId(material) ? material : null, parsed.data.sizes);
    if (!proposal) throw new AssistantError("The sizes could not be read. Please try again.");
    if (!hasText) yield { event: "delta", data: { text: "I filled in the form with what you told me. Please check it." } };
    yield { event: "part_proposal", data: proposal };
  };
}
