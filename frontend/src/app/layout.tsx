import type { Metadata } from 'next';
import { Gabarito, Public_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { ToastProvider } from '@/components/Toasts';

const display = Gabarito({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const body = Public_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
  display: 'swap',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'carousel - an AI barter ring on GenLayer',
  description:
    'Post what you HAVE and what you WANT. Anyone proposes a closed swap loop of two or three tickets. A Broker AI judges whether the ring is mutually satisfying under validator consensus, and clearing the bar seals every ticket in the loop at once. Closed-cycle barter, never pricing, settled on GenLayer.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
