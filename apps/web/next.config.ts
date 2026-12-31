import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const root = fileURLToPath(new URL("../..", import.meta.url));

const base: NextConfig = {
  transpilePackages: ["@cad-ai/api", "@cad-ai/parts"],
  turbopack: { root },
};

const firebase: NextConfig = { ...base, output: "export" };

const vercel: NextConfig = {
  ...base,
  env: { NEXT_PUBLIC_API_URL: "/api" },
  pageExtensions: ["server.ts", "tsx", "ts"],
  serverExternalPackages: ["replicad", "replicad-opencascadejs"],
  outputFileTracingRoot: root,
};

export default process.env.VERCEL ? vercel : firebase;
