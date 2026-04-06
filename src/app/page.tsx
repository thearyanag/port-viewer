import { PortDashboard } from "@/components/port-dashboard";

export default function HomePage() {
  return (
    <main className="relative isolate min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[460px] bg-[radial-gradient(circle_at_top_left,oklch(0.46_0.1_225_/_0.28),transparent_40%),radial-gradient(circle_at_top_right,oklch(0.54_0.12_190_/_0.18),transparent_34%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[420px] bg-[radial-gradient(circle_at_bottom,oklch(0.38_0.1_260_/_0.18),transparent_42%)]" />

      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <PortDashboard />
      </div>
    </main>
  );
}
