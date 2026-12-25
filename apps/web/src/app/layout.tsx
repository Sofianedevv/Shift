import type { Metadata } from 'next';
import { Instrument_Sans, Newsreader } from 'next/font/google';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { MainNav } from '../components/main-nav';
import './globals.css';

const instrument = Instrument_Sans({ subsets: ['latin'], variable: '--font-instrument' });
const newsreader = Newsreader({ subsets: ['latin'], variable: '--font-newsreader' });

export const metadata: Metadata = { title: { default: 'Shift', template: '%s · Shift' } };

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="fr" className={`${instrument.variable} ${newsreader.variable}`}>
      <body>
        <header className="border-line bg-card border-b">
          <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-2 px-4 sm:gap-8 sm:px-8">
            <Link href="/jobs" className="text-lg font-semibold">
              Shift
            </Link>
            <MainNav />
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] px-4 pt-8 pb-16 sm:px-8 sm:pt-10">{children}</main>
      </body>
    </html>
  );
}
