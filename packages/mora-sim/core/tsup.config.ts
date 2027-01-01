// SPDX-License-Identifier: MIT
import { defineConfig } from "tsup";

export default defineConfig([
  {
    entry: ["src/index.ts"],
    format: ["esm", "cjs"],
    dts: true,
    sourcemap: true,
    clean: true,
    target: "es2022",
    outDir: "dist",
  },
  {
    entry: ["src/cli.ts"],
    format: ["esm"],
    dts: false,
    sourcemap: false,
    clean: false,
    target: "node20",
    platform: "node",
    outDir: "dist",
    banner: {
      js: "#!/usr/bin/env node",
    },
    outExtension() {
      return { js: ".js" };
    },
  },
]);
