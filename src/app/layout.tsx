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
  title: "CheatProof — Guided Anti-Cheat RSI Control Plane, 8-Mutant Judge Calibrator & PR Scanner",
  description:
    "Catch reward-hacking AI coding agents live. Run Guided Anti-Cheat RSI loops with OOD kill-switches & SHA-256 receipts, calibrate Python judges against 8 hostile mutants, and scan any GitHub PR with <5 ms Supermemory recall in isolated Daytona Cloud Linux VMs.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "https://cheatproof-sand.vercel.app/",
    siteName: "CheatProof",
    title: "CheatProof — Guided Anti-Cheat RSI Control Plane, 8-Mutant Judge Calibrator & PR Scanner",
    description:
      "Guide closed-loop AI self-improvement without reward hacking, audit evaluators against 8 hostile mutants, and scan live GitHub PRs in isolated Daytona Cloud VMs. Free public sandbox — no signup.",
  },
  twitter: {
    card: "summary_large_image",
    title: "CheatProof — Guided Anti-Cheat RSI Control Plane, 8-Mutant Judge Calibrator & PR Scanner",
    description:
      "Guided Anti-Cheat RSI with OOD kill-switches, 8-mutant judge calibration, and live GitHub PR reward-hacking scans in Daytona Cloud VMs.",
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
