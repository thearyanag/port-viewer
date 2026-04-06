import type { Metadata } from "next";
import { IBM_Plex_Mono, Space_Grotesk } from "next/font/google";
import { Toaster } from "sonner";

import { cn } from "@/lib/utils";

import "./globals.css";

const heading = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-heading",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-mono-custom",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Port Viewer",
  description: "Inspect and close open local ports from a small shadcn dashboard.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={cn(
          heading.variable,
          mono.variable,
          "dark min-h-screen bg-background font-sans text-foreground antialiased",
        )}
      >
        {children}
        <Toaster position="top-right" richColors />
      </body>
    </html>
  );
}
