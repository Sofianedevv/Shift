'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Relit l'état en base tant que ce composant est affiché (ADR-002). */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, 2_500);
    return () => {
      clearInterval(timer);
    };
  }, [router]);
  return null;
}
