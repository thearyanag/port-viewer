import { execFile } from "node:child_process";
import { promisify } from "node:util";

import type { PortProtocol, PortRecord } from "@/lib/port-types";

const execFileAsync = promisify(execFile);
const LINE_PATTERN =
  /^(\S+)\s+(\d+)\s+(\S+)\s+\S+\s+\S+\s+\S+\s+\S+\s+(TCP|UDP)\s+(.+)$/;

function parseEndpoint(rawEndpoint: string, protocol: PortProtocol) {
  const endpoint = rawEndpoint.trim();

  if (protocol === "UDP" && endpoint.includes("->")) {
    return null;
  }

  const match = /^(.*):(\d+)(?:\s+\(([^)]+)\))?$/.exec(endpoint);

  if (!match) {
    return null;
  }

  const port = Number(match[2]);

  if (!Number.isInteger(port) || port <= 0) {
    return null;
  }

  return {
    address: match[1] || "*",
    port,
    state: match[3] ?? null,
  };
}

function parseLsof(stdout: string) {
  return stdout
    .split("\n")
    .slice(1)
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line): PortRecord[] => {
      const match = LINE_PATTERN.exec(line);

      if (!match) {
        return [];
      }

      const [, command, pidText, user, protocolText, endpointText] = match;
      const protocol = protocolText as PortProtocol;
      const endpoint = parseEndpoint(endpointText, protocol);

      if (!endpoint) {
        return [];
      }

      return [
        {
          address: endpoint.address,
          command,
          pid: Number(pidText),
          port: endpoint.port,
          protocol,
          state: endpoint.state,
          user,
        },
      ];
    });
}

async function readPorts(args: string[]) {
  try {
    const { stdout } = await execFileAsync("lsof", args, {
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    });

    return parseLsof(stdout);
  } catch (error) {
    const execError = error as NodeJS.ErrnoException & {
      code?: string;
      stderr?: string;
    };
    const errorCode = String(execError.code);

    if (errorCode === "1") {
      return [];
    }

    if (execError.code === "ENOENT") {
      throw new Error("The `lsof` command is required to inspect open ports.");
    }

    throw new Error(execError.stderr?.trim() || "Failed to inspect open ports.");
  }
}

function mergePorts(records: PortRecord[]) {
  const grouped = new Map<
    string,
    PortRecord & {
      addresses: Set<string>;
    }
  >();

  for (const record of records) {
    const key = [record.pid, record.protocol, record.port, record.command].join(
      ":",
    );
    const existing = grouped.get(key);

    if (existing) {
      existing.addresses.add(record.address);
      continue;
    }

    grouped.set(key, {
      ...record,
      addresses: new Set([record.address]),
    });
  }

  return [...grouped.values()]
    .map(({ addresses, ...record }) => ({
      ...record,
      address: [...addresses].sort().join(", "),
    }))
    .sort((left, right) => {
      if (left.port !== right.port) {
        return left.port - right.port;
      }

      if (left.protocol !== right.protocol) {
        return left.protocol.localeCompare(right.protocol);
      }

      return left.pid - right.pid;
    });
}

export async function listOpenPorts() {
  const [tcpPorts, udpPorts] = await Promise.all([
    readPorts(["-nP", "-iTCP", "-sTCP:LISTEN"]),
    readPorts(["-nP", "-iUDP"]),
  ]);

  const filtered = [...tcpPorts, ...udpPorts].filter(
    (record) => record.pid !== process.pid,
  );

  return mergePorts(filtered);
}

export async function closePort(port: number, pid: number) {
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error("Choose a valid port.");
  }

  if (!Number.isInteger(pid) || pid <= 0) {
    throw new Error("Choose a valid PID.");
  }

  const livePorts = await listOpenPorts();
  const target = livePorts.find(
    (record) => record.pid === pid && record.port === port,
  );

  if (!target) {
    throw new Error("That process is no longer listening on the selected port.");
  }

  try {
    process.kill(pid, "SIGTERM");
  } catch (error) {
    const killError = error as NodeJS.ErrnoException;

    if (killError.code === "ESRCH") {
      return;
    }

    if (killError.code === "EPERM") {
      throw new Error(
        "Permission denied while trying to stop that process. Try a port owned by your user.",
      );
    }

    throw killError;
  }
}
