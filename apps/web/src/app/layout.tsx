import type { Metadata } from 'next';
import { Geist, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { AppNav } from '../components/app-nav';
import { MobileNav } from '../components/mobile-nav';
import { ToastProvider } from '../components/ui/toast';
import { readTheme } from '../lib/session';
import './globals.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' });
const jetbrains = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains' });

export const metadata: Metadata = { title: { default: 'Shift', template: '%s · Shift' } };

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="fr"
      data-theme={await readTheme()}
      className={`${geist.variable} ${jetbrains.variable}`}
    >
      <body>
        <a
          href="#main"
          className="button button-primary fixed top-2 left-2 z-30 not-focus-visible:sr-only"
        >
          Aller au contenu
        </a>
        <ToastProvider>
          <div className="lg:grid lg:grid-cols-[224px_minmax(0,1fr)]">
            <aside
              aria-label="Navigation"
              className="border-line bg-card sticky top-0 hidden h-dvh border-r lg:block"
            >
              <AppNav />
            </aside>
            <MobileNav>
              <AppNav />
            </MobileNav>
            <main id="main" className="min-w-0">
              {children}
            </main>
          </div>
        </ToastProvider>
      </body>
    </html>
  );
}
