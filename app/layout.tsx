import "@fontsource/instrument-sans/400.css";
import "@fontsource/instrument-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "./globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import { cssVariables } from "@/shared/tokens";

export const metadata: Metadata = { title: "Customer rule memory", description: "What each shipper wants, learned from operators' edits and checked before it goes live." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><style>{cssVariables()}</style></head>
      <body>
        <header className="top">
          <Link href="/" className="brand">Customer rule memory</Link>
          <nav aria-label="Main">
            <Link href="/">Study results</Link>
            <Link href="/console">Memory console</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
