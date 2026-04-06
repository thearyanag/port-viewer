#!/usr/bin/env node

import { execFileSync, spawn } from "node:child_process";
import {
  accessSync,
  constants,
  readdirSync,
  realpathSync,
  statSync,
} from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptPath = realpathSync(fileURLToPath(import.meta.url));
const projectRoot = dirname(dirname(scriptPath));
const nextBin = join(projectRoot, "node_modules", "next", "dist", "bin", "next");
const buildIdFile = join(projectRoot, ".next", "BUILD_ID");
const preferredPort = Number(process.env.PORT_VIEWER_PORT || "47821");
const host = "127.0.0.1";
const skipBrowserOpen = process.env.PORT_VIEWER_NO_OPEN === "1";
const buildInputs = [
  "src",
  "package.json",
  "pnpm-lock.yaml",
  "next.config.ts",
  "tsconfig.json",
  "postcss.config.mjs",
  "components.json",
];

function ensureDependencies() {
  try {
    accessSync(nextBin, constants.F_OK);
  } catch {
    throw new Error(
      "Next.js is not installed yet. Run `pnpm install` inside the project first.",
    );
  }
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function collectFiles(targetPath) {
  const stats = statSync(targetPath);

  if (stats.isFile()) {
    return [{ path: targetPath, mtimeMs: stats.mtimeMs }];
  }

  return readdirSync(targetPath, { withFileTypes: true }).flatMap((entry) =>
    collectFiles(join(targetPath, entry.name)),
  );
}

function latestInputMtime() {
  return buildInputs
    .map((input) => join(projectRoot, input))
    .flatMap((inputPath) => collectFiles(inputPath))
    .reduce((latest, entry) => Math.max(latest, entry.mtimeMs), 0);
}

function hasFreshBuild() {
  try {
    const buildStats = statSync(buildIdFile);

    return buildStats.mtimeMs >= latestInputMtime();
  } catch {
    return false;
  }
}

async function isPortAvailable(port) {
  return new Promise((resolve) => {
    const tester = createServer()
      .once("error", () => resolve(false))
      .once("listening", () => {
        tester.close(() => resolve(true));
      });

    tester.listen(port, host);
  });
}

async function findPort(start, maxAttempts = 20) {
  for (let offset = 0; offset < maxAttempts; offset += 1) {
    const candidate = start + offset;

    if (await isPortAvailable(candidate)) {
      return candidate;
    }
  }

  throw new Error("Unable to find a free local port for the viewer.");
}

async function waitForServer(url, child) {
  const deadline = Date.now() + 30_000;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error("The Next.js server exited before it became ready.");
    }

    try {
      const response = await fetch(url, { cache: "no-store" });

      if (response.ok) {
        return;
      }
    } catch {
      // Keep polling until the server is ready or times out.
    }

    await sleep(400);
  }

  throw new Error("Timed out while waiting for the viewer to start.");
}

function buildApp() {
  console.log("Building port viewer...");

  execFileSync(process.execPath, [nextBin, "build"], {
    cwd: projectRoot,
    stdio: "inherit",
  });
}

function createLogBuffer(limit = 60) {
  const lines = [];

  return {
    append(chunk) {
      const text = chunk.toString("utf8");

      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();

        if (!trimmed) {
          continue;
        }

        lines.push(trimmed);

        if (lines.length > limit) {
          lines.shift();
        }
      }
    },
    format() {
      return lines.join("\n");
    },
  };
}

function openBrowser(url) {
  try {
    if (process.platform === "darwin") {
      execFileSync("open", [url], { stdio: "ignore" });
      return true;
    }

    const detached = {
      detached: true,
      stdio: "ignore",
    };

    if (process.platform === "win32") {
      const child = spawn("cmd", ["/c", "start", "", url], detached);
      child.unref();
      return true;
    }

    const child = spawn("xdg-open", [url], detached);
    child.unref();
    return true;
  } catch {
    return false;
  }
}

async function main() {
  ensureDependencies();

  const port = await findPort(preferredPort);
  const url = `http://${host}:${port}`;

  if (!hasFreshBuild()) {
    buildApp();
  }
  const logs = createLogBuffer();

  const child = spawn(
    process.execPath,
    [nextBin, "start", "--hostname", host, "--port", String(port)],
    {
      cwd: projectRoot,
      env: {
        ...process.env,
        PORT: String(port),
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  child.stdout?.on("data", (chunk) => {
    logs.append(chunk);
  });

  child.stderr?.on("data", (chunk) => {
    logs.append(chunk);
  });

  const shutdown = () => {
    if (!child.killed) {
      child.kill("SIGTERM");
    }
  };

  process.on("SIGINT", () => {
    shutdown();
    process.exit(0);
  });

  process.on("SIGTERM", () => {
    shutdown();
    process.exit(0);
  });

  try {
    await waitForServer(`${url}/api/ports`, child);
  } catch (error) {
    const details = logs.format();

    if (details) {
      console.error(details);
    }

    throw error;
  }

  if (!skipBrowserOpen) {
    openBrowser(url);
  }

  console.log(`Open at -> ${url}`);

  child.on("exit", (code) => {
    process.exit(code ?? 0);
  });
}

main().catch((error) => {
  const message =
    error instanceof Error ? error.message : "Port viewer failed to start.";

  console.error(message);
  process.exit(1);
});
