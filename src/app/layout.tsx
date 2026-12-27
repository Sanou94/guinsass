import type { Metadata, Viewport } from "next";
import { Inter, Manrope } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });
const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: {
    default: "Guinsass — Facturation, stock, caisse et finance pour les PME OHADA",
    template: "%s · Guinsass",
  },
  description:
    "Guinsass réunit devis, factures, stock multi-dépôts, inventaires, caisse, comptes clients et comptabilité SYSCOHADA dans une interface simple et ergonomique.",
  applicationName: "Guinsass",
};

export const viewport: Viewport = {
  themeColor: "#2a2870",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${inter.variable} ${manrope.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  );
}
