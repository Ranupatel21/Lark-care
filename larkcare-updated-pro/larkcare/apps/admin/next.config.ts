import { resolve } from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  turbopack: { root: resolve(__dirname, "../..") },
};

export default config;
