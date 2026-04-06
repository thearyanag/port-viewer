"use client";

import {
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
} from "react";
import {
  Activity,
  Cpu,
  RefreshCw,
  Search,
  ShieldAlert,
  Wifi,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import type { PortRecord, PortsResponse } from "@/lib/port-types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
});

const searchInRecord = (record: PortRecord, query: string) => {
  const haystack = [
    record.command,
    record.user,
    record.address,
    record.protocol,
    record.port,
    record.pid,
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(query);
};

type SummaryCard = {
  icon: typeof Activity;
  label: string;
  value: number;
};

async function fetchPortsFromApi() {
  const response = await fetch("/api/ports", { cache: "no-store" });
  const data = (await response.json()) as PortsResponse & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || "Unable to load open ports.");
  }

  return data;
}

export function PortDashboard() {
  const [ports, setPorts] = useState<PortRecord[]>([]);
  const [query, setQuery] = useState("");
  const [closingKey, setClosingKey] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const deferredQuery = useDeferredValue(query.trim().toLowerCase());

  const refreshPortsInEffect = useEffectEvent(async (mode: "initial" | "poll") => {
    if (mode === "initial") {
      setIsLoading(true);
    }

    try {
      const data = await fetchPortsFromApi();
      setPorts(data.ports);
      setLastUpdated(data.generatedAt);
    } catch (error) {
      if (mode !== "poll") {
        const message =
          error instanceof Error ? error.message : "Unable to load open ports.";

        toast.error(message);
      }
    } finally {
      setIsLoading(false);
    }
  });

  useEffect(() => {
    void refreshPortsInEffect("initial");

    const pollId = window.setInterval(() => {
      void refreshPortsInEffect("poll");
    }, 5000);

    return () => window.clearInterval(pollId);
  }, []);

  async function refreshPortsManually() {
    setIsRefreshing(true);

    try {
      const data = await fetchPortsFromApi();
      setPorts(data.ports);
      setLastUpdated(data.generatedAt);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to load open ports.";

      toast.error(message);
    } finally {
      setIsRefreshing(false);
    }
  }

  const filteredPorts = useMemo(() => {
    if (!deferredQuery) {
      return ports;
    }

    return ports.filter((record) => searchInRecord(record, deferredQuery));
  }, [deferredQuery, ports]);

  const summaryCards = useMemo<SummaryCard[]>(
    () => [
      {
        icon: Activity,
        label: "Total listeners",
        value: ports.length,
      },
      {
        icon: Cpu,
        label: "TCP ports",
        value: ports.filter((record) => record.protocol === "TCP").length,
      },
      {
        icon: Wifi,
        label: "UDP ports",
        value: ports.filter((record) => record.protocol === "UDP").length,
      },
    ],
    [ports],
  );

  async function handleClose(record: PortRecord) {
    const confirmed = window.confirm(
      `Terminate ${record.command} (PID ${record.pid}) to close port ${record.port}?`,
    );

    if (!confirmed) {
      return;
    }

    const key = `${record.pid}:${record.port}`;
    setClosingKey(key);

    try {
      const response = await fetch(
        `/api/ports?port=${record.port}&pid=${record.pid}`,
        {
          method: "DELETE",
        },
      );
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(data.error || "Unable to close the port.");
      }

      toast.success(`Sent SIGTERM to ${record.command} on port ${record.port}.`);
      void refreshPortsManually();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to close the port.";

      toast.error(message);
    } finally {
      setClosingKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        {summaryCards.map(({ icon: Icon, label, value }) => (
          <Card key={label} className="overflow-hidden">
            <CardContent className="flex items-center justify-between gap-4 p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">
                  {label}
                </p>
                <p className="mt-3 text-3xl font-semibold tracking-tight">
                  {value}
                </p>
              </div>
              <div className="rounded-2xl border border-border/70 bg-background/80 p-3 shadow-sm">
                <Icon className="size-6 text-primary" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <CardTitle>Active ports</CardTitle>
            <CardDescription>
              Search by process, PID, address, or port. Closing a port sends
              `SIGTERM` to the owning process.
            </CardDescription>
          </div>

          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <div className="relative min-w-[260px] flex-1 sm:min-w-[320px]">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search open ports"
                className="pl-11"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Find 3000, postgres, node..."
                value={query}
              />
            </div>

            <Button
              className="shrink-0"
              disabled={isRefreshing}
              onClick={() => void refreshPortsManually()}
              variant="outline"
            >
              <RefreshCw
                className={isRefreshing ? "size-4 animate-spin" : "size-4"}
              />
              Refresh
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="flex flex-col gap-3 rounded-[1.35rem] border border-border/70 bg-background/70 p-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-primary" />
              <p>
                System-owned services may refuse to terminate. The viewer hides
                its own server process so you do not kill the dashboard by
                mistake.
              </p>
            </div>

            <p className="font-mono text-xs uppercase tracking-[0.24em]">
              {lastUpdated
                ? `Updated ${timeFormatter.format(new Date(lastUpdated))}`
                : "Waiting for first scan"}
            </p>
          </div>

          <div className="overflow-hidden rounded-[1.35rem] border border-border/70 bg-background/70">
            <div className="max-h-[560px] overflow-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-background/95 backdrop-blur">
                  <TableRow>
                    <TableHead>Port</TableHead>
                    <TableHead>Protocol</TableHead>
                    <TableHead>Address</TableHead>
                    <TableHead>Process</TableHead>
                    <TableHead>PID</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {isLoading ? (
                    <TableRow>
                      <TableCell className="py-14 text-center text-muted-foreground" colSpan={8}>
                        Scanning your machine for listening ports...
                      </TableCell>
                    </TableRow>
                  ) : filteredPorts.length === 0 ? (
                    <TableRow>
                      <TableCell className="py-14 text-center text-muted-foreground" colSpan={8}>
                        {ports.length === 0
                          ? "No open ports were found."
                          : "No ports match the current search."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredPorts.map((record) => {
                      const key = `${record.pid}:${record.port}:${record.protocol}`;
                      const isClosing = closingKey === `${record.pid}:${record.port}`;

                      return (
                        <TableRow key={key}>
                          <TableCell className="font-mono text-base font-semibold">
                            {record.port}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                record.protocol === "TCP" ? "default" : "secondary"
                              }
                            >
                              {record.protocol}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {record.address}
                          </TableCell>
                          <TableCell className="font-semibold">{record.command}</TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {record.pid}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {record.user}
                          </TableCell>
                          <TableCell>
                            {record.state ? (
                              <Badge variant="outline">{record.state}</Badge>
                            ) : (
                              <span className="text-xs uppercase tracking-[0.22em] text-muted-foreground">
                                Open
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              disabled={isClosing}
                              onClick={() => void handleClose(record)}
                              size="sm"
                              variant="destructive"
                            >
                              <XCircle
                                className={
                                  isClosing ? "size-4 animate-spin" : "size-4"
                                }
                              />
                              Close
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
