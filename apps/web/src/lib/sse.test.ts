import { expect, it } from "vitest";
import { readSse } from "./sse";

it("joins events split across chunks, including inside a character", async () => {
  const bytes = new TextEncoder().encode('event: delta\ndata: {"text":"5 × 3"}\n\nevent: done\ndata: {}\n\n');
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
      controller.close();
    },
  });
  const events = [];
  for await (const event of readSse(body)) events.push(event);
  expect(events).toEqual([
    { event: "delta", data: '{"text":"5 × 3"}' },
    { event: "done", data: "{}" },
  ]);
});
