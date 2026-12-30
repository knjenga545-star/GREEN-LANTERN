// Writes the default mod to public/Ringwright-GTA-SA.zip.  Run: node scripts/make-zip.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "vite";

const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "error" });
try {
  const { buildZip } = await server.ssrLoadModule("/src/mod/build.ts");
  const { DEFAULTS } = await server.ssrLoadModule("/src/mod/config.ts");
  const zip = await buildZip(DEFAULTS);
  mkdirSync("public", { recursive: true });
  writeFileSync("public/Ringwright-GTA-SA.zip", zip);
  console.log(`public/Ringwright-GTA-SA.zip, ${zip.length} bytes`);
} finally {
  await server.close();
}
