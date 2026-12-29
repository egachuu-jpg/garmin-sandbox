import type { Metadata, Viewport } from 'next';
import { Barlow_Condensed, Inter } from 'next/font/google';
import { RegisterSW } from '@/components/pwa/RegisterSW';
import './globals.css';

const sans = Inter({ subsets: ['latin'], variable: '--font-sans' });
// Road-sign numerals: page titles, distances, dates and scores.
const display = Barlow_Condensed({ subsets: ['latin'], weight: '600', variable: '--font-display' });

export const metadata: Metadata = {
  title: 'Garmin Coach',
  description: 'AI fitness coach',
  manifest: '/manifest.json',
  icons: { icon: '/icon-192.png', apple: '/apple-icon.png' },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Coach',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Required for env(safe-area-inset-*) to report anything on iPhone.
  viewportFit: 'cover',
  themeColor: '#0d1211',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`}>
      <body className="font-sans">
        <RegisterSW />
        {children}
      </body>
    </html>
  );
}
