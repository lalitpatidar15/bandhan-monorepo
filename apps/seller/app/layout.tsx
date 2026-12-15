import type { Metadata } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import "@bandhan/ui/styles.css";
import "./globals.css";
import "@bandhan/ui/premium.css";
import { Providers } from "./providers";
import { Toaster } from "react-hot-toast";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--bhn-font-sans",
});

const cormorant = Cormorant_Garamond({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--bhn-font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Bandhan Product Seller",
  description: "Product seller portal for Bandhan marketplace",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${cormorant.variable} h-full antialiased`}
    >
      <body className="bhn-premium-portal min-h-screen bg-[var(--bhn-bg)] text-[var(--bhn-text)] font-[var(--bhn-font-sans)]" suppressHydrationWarning>
        <Providers>
          {children}
        </Providers>
        <Toaster position="top-right" />
      </body>
    </html>
  );
}