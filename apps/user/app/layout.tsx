import "@bandhan/ui/styles.css";
import "./globals.css";
import "@bandhan/ui/premium.css";
import type { Metadata } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import AppShellClient from "@/components/AppShellClient";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--bhn-font-sans",
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--bhn-font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Bandhan — Weddings & Beyond",
  description: "Products, rentals, services and venues for weddings and events, plus courses and careers.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning className={`${manrope.variable} ${cormorant.variable} bhn-premium-portal`}>
        <AppShellClient>{children}</AppShellClient>
      </body>
    </html>
  );
}
