import type { AssistantMode, BuildResult, ChatEvents, MaterialId, PartProposal, Rejection } from "@cad-ai/parts";
import { fetchInBrowser } from "./browser-api";
import { readSse } from "./sse";

const apiUrl =
  process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === "production" ? null : "http://localhost:3101");

const send = (path: string, init: RequestInit) =>
  apiUrl === null ? fetchInBrowser(path, init) : fetch(`${apiUrl}${path}`, init);

export type PartRequest = { templateId: string; material: MaterialId; params: Record<string, number> };
export type ChatMessage = { role: "user" | "assistant"; content: string };
export type CurrentForm = Omit<PartRequest, "material"> & { material: MaterialId | null };

export class RejectedError extends Error {
  constructor(readonly rejection: Rejection) {
    super(rejection.message);
  }
}

async function post(path: string, body: unknown, signal?: AbortSignal) {
  let response: Response;
  try {
    response = await send(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error(
      apiUrl === null
        ? "The part builder did not load. Check your connection, then try again."
        : "Can't reach the server. Check that the API is running, then try again.",
    );
  }
  if (!response.ok) {
    const rejection: Partial<Rejection> = await response.json().catch(() => ({}));
    throw new RejectedError({ message: "Something went wrong. Please try again.", issues: [], checks: [], ...rejection });
  }
  return response;
}

export async function fetchAssistantMode(signal: AbortSignal): Promise<AssistantMode> {
  const response = await send("/assistant", { signal });
  const { mode }: { mode: AssistantMode } = await response.json();
  return mode;
}

export async function buildPart(request: PartRequest, signal: AbortSignal): Promise<BuildResult> {
  return (await post("/parts/build", request, signal)).json();
}

export async function downloadPart(request: PartRequest, format: "dxf" | "step") {
  const response = await post("/parts/export", { ...request, format, demo: true });
  const name = /filename="(.+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1];
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = name ?? `part.${format}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function streamChat(
  input: { messages: ChatMessage[]; current: CurrentForm | null },
  handlers: { onText: (text: string) => void; onProposal: (proposal: PartProposal) => void },
  signal: AbortSignal,
) {
  const { body } = await post("/chat", input, signal);
  if (!body) throw new Error("The reply was empty. Please try again.");
  for await (const { event, data } of readSse(body)) {
    if (event === "delta") {
      const { text }: ChatEvents["delta"] = JSON.parse(data);
      handlers.onText(text);
    } else if (event === "part_proposal") {
      const proposal: ChatEvents["part_proposal"] = JSON.parse(data);
      handlers.onProposal(proposal);
    } else if (event === "error") {
      const { message }: ChatEvents["error"] = JSON.parse(data);
      throw new Error(message);
    } else if (event === "done") {
      return;
    }
  }
  throw new Error("The connection was lost. Please try again.");
}
