import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readExecutionProfile } from "./execution-profile.mjs";

const [command, ...args] = process.argv.slice(2);
if (!["dev", "build"].includes(command)) throw new Error("Expected dev or build.");
const managedLinux = readExecutionProfile() === "managed-linux";

if (managedLinux && command === "build") {
  const result = spawnSync("bash", [
    fileURLToPath(new URL("./build-verified.sh", import.meta.url)), ...args,
  ], { stdio: "inherit" });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}

// Keep this workspace on its configured port. Silent fallback changes the
// extension origin and can send its pairing token to an unrelated local app.
let localPort = process.env.APPLYFLOW_PORT;
if (!localPort) {
  try { localPort = readFileSync(new URL("../.dev.vars", import.meta.url), "utf8").match(/^APPLYFLOW_PORT=["']?(\d+)["']?\s*$/m)?.[1]; }
  catch (error) { if (error.code !== "ENOENT") throw error; }
}
localPort ||= "5174";
if (!/^\d+$/.test(localPort) || Number(localPort) < 1024 || Number(localPort) > 65535) throw new Error("APPLYFLOW_PORT must be a port from 1024 to 65535.");

// Import in this process so the preview owner retains its PID and signals.
const cli = new URL(managedLinux
  ? "../node_modules/vite/bin/vite.js"
  : "../node_modules/vinext/dist/cli.js", import.meta.url);
process.argv = [process.execPath, fileURLToPath(cli), command,
  ...(!managedLinux && command === "dev" ? ["--port", localPort] : []), ...args];
await import(cli.href);
