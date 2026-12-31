import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const config: NextConfig = {
  output: "export",
  transpilePackages: ["@cad-ai/api", "@cad-ai/parts"],
  turbopack: { root: fileURLToPath(new URL("../..", import.meta.url)) },
};

export default config;
