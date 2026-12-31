export type WorkerRequest = { id: number; path: string; method: string; body: string | null };
export type WorkerReply = { id: number; status: number; headers: [string, string][]; body: ArrayBuffer };

type Waiting = { resolve: (response: Response) => void; reject: (error: Error) => void };

const waiting = new Map<number, Waiting>();
let worker: Worker | null = null;
let lastId = 0;

function startWorker() {
  const started = new Worker(new URL("./api.worker.ts", import.meta.url), { type: "module" });
  started.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
    waiting.get(data.id)?.resolve(new Response(data.body, { status: data.status, headers: data.headers }));
    waiting.delete(data.id);
  };
  started.onerror = () => {
    started.terminate();
    worker = null;
    for (const { reject } of waiting.values()) reject(new Error("The part builder stopped"));
    waiting.clear();
  };
  return started;
}

export function fetchInBrowser(path: string, { method = "GET", body, signal }: RequestInit): Promise<Response> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));
    lastId += 1;
    const id = lastId;
    waiting.set(id, { resolve, reject });
    signal?.addEventListener(
      "abort",
      () => {
        waiting.delete(id);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
    worker ??= startWorker();
    const request: WorkerRequest = { id, path, method, body: typeof body === "string" ? body : null };
    worker.postMessage(request);
  });
}
