import { createApp } from "@cad-ai/api/app";
import { demoAssistant } from "@cad-ai/api/demo-assistant";
import type { WorkerReply, WorkerRequest } from "./browser-api";

const app = createApp({ assistant: demoAssistant, mode: "demo", webOrigin: "" });

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  const { id, path, method, body } = data;
  const response = await app.request(path, { method, body, headers: { "Content-Type": "application/json" } });
  const reply: WorkerReply = {
    id,
    status: response.status,
    headers: [...response.headers],
    body: await response.arrayBuffer(),
  };
  self.postMessage(reply, { transfer: [reply.body] });
};
