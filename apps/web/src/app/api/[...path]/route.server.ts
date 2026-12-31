import { createAppFromEnv } from "@cad-ai/api";
import { Hono } from "hono";

export const maxDuration = 60;

const app = new Hono().route("/api", createAppFromEnv(process.env));
const handle = (request: Request) => app.fetch(request);

export { handle as GET, handle as POST };
