import type { Metadata } from 'next';
import { Cormorant_Garamond, Manrope } from 'next/font/google';
import '@bandhan/ui/styles.css';
import './globals.css';
import Providers from './providers';
import { Toaster } from 'react-hot-toast';

const manrope = Manrope({
  subsets: ['latin'],
  variable: '--bhn-font-sans',
});

const cormorant = Cormorant_Garamond({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  variable: '--bhn-font-display',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Bandhan Admin Panel',
  description: 'Manage all Bandhan platforms - Student, User, and Job Seeker panels',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${manrope.variable} ${cormorant.variable}`}>
      <body className={`${manrope.variable} ${cormorant.variable}`} suppressHydrationWarning>
        <Providers>{children}</Providers>
        <Toaster position="top-right" />
      </body>
    </html>
  );
}