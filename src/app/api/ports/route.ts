import { NextResponse } from "next/server";

import { closePort, listOpenPorts } from "@/lib/ports";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const ports = await listOpenPorts();

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      ports,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to load open ports.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const port = Number(new URL(request.url).searchParams.get("port"));
  const pid = Number(new URL(request.url).searchParams.get("pid"));

  try {
    await closePort(port, pid);

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to close the port.";

    return NextResponse.json({ error: message }, { status: 400 });
  }
}
