import { execFileSync } from "node:child_process";
import { cp, mkdir } from "node:fs/promises";
execFileSync(process.execPath, ["scripts/openapi.mjs"], { stdio: "inherit" });
execFileSync(process.execPath, ["server/build.mjs"], { stdio: "inherit" });
execFileSync(
  process.execPath,
  ["node_modules/typescript/bin/tsc", "-p", "tsconfig.build.json"],
  { stdio: "inherit" },
);
await mkdir("build/apps/web", { recursive: true });
await cp("apps/web", "build/apps/web", { recursive: true });
await mkdir("build/docs/api", { recursive: true });
await cp("docs/api/openapi.json", "build/docs/api/openapi.json");
console.log(
  "Compiled marketplace API, provider contracts, web assets and legacy worker.",
);
