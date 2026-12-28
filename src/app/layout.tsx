import type { Metadata, Viewport } from "next";
import { Archivo, Red_Hat_Mono } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";
import { Providers } from "./providers";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

const redHatMono = Red_Hat_Mono({
  subsets: ["latin"],
  variable: "--font-red-hat-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://cheatproof-sand.vercel.app"),
  title: "CheatProof — Live Anti-Cheat Sandbox Arena for AI Coding Agents",
  description:
    "Catch cheating AI coding agents live. Run Honest AI vs. Cheater AI patches through <5 ms Supermemory repeat bans, AST Code X-Ray, isolated Daytona Cloud Linux VMs, 37 live exploits, and a REUSE sequential anti-luck gate. Free public sandbox, no signup.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "https://cheatproof-sand.vercel.app/",
    siteName: "CheatProof",
    title: "CheatProof — Live Anti-Cheat Sandbox Arena for AI Coding Agents",
    description:
      "Pit Honest AI vs. Cheater AI across 37 executable exploits, <5 ms Supermemory bans, Daytona Cloud Linux VMs, and sequential anti-luck grading. Start free — no signup.",
  },
  twitter: {
    card: "summary_large_image",
    title: "CheatProof — Live Anti-Cheat Sandbox Arena for AI Coding Agents",
    description:
      "AI coding agents try to cheat benchmarks. Watch CheatProof catch 37 live exploits in Daytona Cloud VMs and keep false wins under 5%.",
  },
};

export const viewport: Viewport = {
  themeColor: "#e2e8e8",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${archivo.variable} ${redHatMono.variable}`}>
      <body className="min-h-screen">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
