import type { ChatEvents, MaterialId } from "@cad-ai/parts";

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type CurrentForm = {
  templateId: string;
  material: MaterialId | null;
  params: Record<string, number>;
};

export type ChatInput = { messages: ChatMessage[]; current: CurrentForm | null; signal: AbortSignal };

export type AssistantEvent = {
  [K in "delta" | "part_proposal"]: { event: K; data: ChatEvents[K] };
}["delta" | "part_proposal"];

export type Assistant = (input: ChatInput) => AsyncIterable<AssistantEvent>;

export class AssistantError extends Error {}
