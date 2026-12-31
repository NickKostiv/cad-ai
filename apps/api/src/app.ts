import {
  type AssistantMode,
  type BuildResult,
  type Check,
  checkSupplierLimits,
  findTemplate,
  flatPattern,
  flatPatternDxf,
  isMaterialId,
  type Issue,
  kFactorOf,
  type MaterialId,
  type Prepared,
  type Rejection,
  supplierLimits,
} from "@cad-ai/parts";
import { buildSolid, loadKernel, previewMesh, stepFile } from "@cad-ai/parts/kernel";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { type Assistant, AssistantError } from "./assistant";

const material = z.custom<MaterialId>(isMaterialId, "Unknown material");
const params = z.record(z.string(), z.number());

const chatBody = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(4000) }))
    .min(1)
    .max(40)
    .refine((messages) => messages.at(-1)?.role === "user", "The last message must be from the user"),
  current: z.object({ templateId: z.string(), material: material.nullable(), params }).nullable().default(null),
});

const partBody = z.object({ templateId: z.string(), material, params });
const exportBody = partBody.extend({ format: z.enum(["dxf", "step"]), demo: z.boolean().default(false) });

type Request = z.infer<typeof partBody>;
type Accepted = { ok: true; title: string; material: MaterialId; prepared: Prepared; checks: Check[] };

const reject = (message: string, issues: Issue[] = [], checks: Check[] = []): { ok: false; rejection: Rejection } => ({
  ok: false,
  rejection: { message, issues, checks },
});

function accept(request: Request): Accepted | ReturnType<typeof reject> {
  const template = findTemplate(request.templateId);
  if (!template) return reject("Unknown template.");
  const result = template.prepare(request.params);
  if (!result.ok) return reject("Some sizes need a change.", result.issues);
  const checks = checkSupplierLimits(result.value.part, request.material);
  return { ok: true, title: template.name, material: request.material, prepared: result.value, checks };
}

export function createApp(options: { assistant: Assistant; mode: AssistantMode; webOrigin: string }) {
  const app = new Hono();

  app.use(cors({ origin: options.webOrigin, exposeHeaders: ["Content-Disposition"] }));
  app.use(bodyLimit({ maxSize: 256 * 1024 }));
  app.onError((error, c) => {
    console.error(error.name, c.req.path);
    return c.json({ message: "Something went wrong on the server.", issues: [], checks: [] } satisfies Rejection, 500);
  });

  app.get("/health", (c) => c.json({ status: "ok" }));
  app.get("/assistant", (c) => c.json({ mode: options.mode }));

  app.post("/chat", async (c) => {
    const body = chatBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ message: "The message could not be read." }, 400);
    return streamSSE(c, async (stream) => {
      const abort = new AbortController();
      stream.onAbort(() => abort.abort());
      try {
        for await (const { event, data } of options.assistant({ ...body.data, signal: abort.signal })) {
          await stream.writeSSE({ event, data: JSON.stringify(data) });
        }
        await stream.writeSSE({ event: "done", data: "{}" });
      } catch (error) {
        if (abort.signal.aborted) return;
        if (!(error instanceof AssistantError)) console.error("chat failed:", error instanceof Error ? error.name : "unknown");
        const message = error instanceof AssistantError ? error.message : "The assistant is not available right now. You can still fill in the form.";
        await stream.writeSSE({ event: "error", data: JSON.stringify({ message }) });
      }
    });
  });

  app.post("/parts/build", async (c) => {
    const body = partBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(reject("Choose a material and fill in every size.").rejection, 400);
    const accepted = accept(body.data);
    if (!accepted.ok) return c.json(accepted.rejection, 422);
    await loadKernel();
    const { part, dimensions } = accepted.prepared;
    const { widthMm, lengthMm } = flatPattern(part, kFactorOf(supplierLimits));
    const result: BuildResult = {
      mesh: previewMesh(buildSolid(part)),
      dimensions,
      flat: { widthMm, lengthMm },
      checks: accepted.checks,
    };
    return c.json(result);
  });

  app.post("/parts/export", async (c) => {
    const body = exportBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(reject("The export request could not be read.").rejection, 400);
    const accepted = accept(body.data);
    if (!accepted.ok) return c.json(accepted.rejection, 422);
    const { checks, prepared } = accepted;
    if (checks.some((check) => check.status === "fail")) {
      return c.json(reject("The supplier cannot make this part as it is.", [], checks).rejection, 422);
    }
    const unchecked = checks.some((check) => check.status === "unchecked");
    if (unchecked && !body.data.demo) {
      return c.json(reject("Not checked by a supplier yet.", [], checks).rejection, 422);
    }

    const { format } = body.data;
    const title = `${accepted.title}, ${accepted.material}, ${prepared.part.thicknessMm} mm`;
    const mark = { title, demo: unchecked };
    let file: string;
    if (format === "dxf") {
      file = flatPatternDxf(flatPattern(prepared.part, kFactorOf(supplierLimits)), mark);
    } else {
      await loadKernel();
      file = await stepFile(buildSolid(prepared.part), mark);
    }
    const name = `${unchecked ? "DEMO-" : ""}${body.data.templateId}.${format}`;
    return c.body(file, 200, {
      "Content-Type": format === "dxf" ? "application/dxf" : "application/step",
      "Content-Disposition": `attachment; filename="${name}"`,
    });
  });

  return app;
}
