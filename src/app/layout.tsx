import type { Metadata, Viewport } from "next";
import { Geist_Mono, Hanken_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const sans = Hanken_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-sans", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

const description = "L'actualité géopolitique et économique du monde, située sur un globe et classée par domaine.";

// Vercel fournit l'adresse publique ; elle sert aux liens absolus de l'image d'aperçu.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(host ? `https://${host}` : "http://localhost:3000"),
  title: { default: "Vigie, l'actualité du monde sur une carte", template: "%s · Vigie" },
  description,
  applicationName: "Vigie",
  openGraph: { title: "Vigie", description, locale: "fr_FR", type: "website" },
};

export const viewport: Viewport = { themeColor: "#0c0d0e", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={`${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
