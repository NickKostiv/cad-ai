import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const root = fileURLToPath(new URL("../..", import.meta.url));

const config: NextConfig = {
  transpilePackages: ["@cad-ai/api", "@cad-ai/parts"],
  serverExternalPackages: ["replicad", "replicad-opencascadejs"],
  outputFileTracingRoot: root,
  turbopack: { root },
};

export default config;
