export type PortProtocol = "TCP" | "UDP";

export type PortRecord = {
  address: string;
  command: string;
  pid: number;
  port: number;
  protocol: PortProtocol;
  state: string | null;
  user: string;
};

export type PortsResponse = {
  generatedAt: string;
  ports: PortRecord[];
};
