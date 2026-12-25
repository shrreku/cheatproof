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
  title: "CheatProof: live anti-cheat arena for coding agents",
  description:
    "An honest coding agent and a red-team agent send patches through the same three checks. Watch which ones reach the champion slot, across 37 executable exploits and a sequential error-budget gate.",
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
