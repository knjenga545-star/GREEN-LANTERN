// Plays the compiled scripts through a mock San Andreas.  Run: node scripts/playtest.mjs
import { createServer } from "vite";
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "error" });
try {
  const { run } = await server.ssrLoadModule("/scripts/playtest.ts");
  process.exitCode = run() ? 0 : 1;
} finally {
  await server.close();
}
