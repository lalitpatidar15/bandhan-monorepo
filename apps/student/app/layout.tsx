import type { Metadata } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import "@bandhan/ui/styles.css";
import "./globals.css";
import "@bandhan/ui/premium.css";
import ReduxProvider from "@/app/redux/provider";
import RouteGuard from "@/components/auth/RouteGuard";
import { Toaster } from "react-hot-toast";
import ThemeLock from "@/components/ThemeLock";

const manrope = Manrope({
  variable: "--bhn-font-sans",
  subsets: ["latin"],
});

const cormorant = Cormorant_Garamond({
  weight: ["400", "500", "600", "700"],
  variable: "--bhn-font-display",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Bandhan Academy",
  description: "Courses and instructor tools for the Bandhan learning portal.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${cormorant.variable} h-full antialiased`}
    >
      <body
        className="bhn-premium-portal min-h-full flex flex-col bg-[var(--bhn-bg)] text-[var(--bhn-text)] font-[var(--bhn-font-sans)]"
        suppressHydrationWarning
      >
        <ThemeLock />
        <ReduxProvider>
          <RouteGuard>{children}</RouteGuard>
        </ReduxProvider>
        <Toaster position="top-right" />
      </body>
    </html>
  );
}
