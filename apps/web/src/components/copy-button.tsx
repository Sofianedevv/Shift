'use client';

import { useState } from 'react';

export function CopyButton({ text, label = 'Copier' }: { text: string; label?: string }) {
  const [result, setResult] = useState<'copied' | 'refused' | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult('copied');
    } catch {
      setResult('refused');
    }
    setTimeout(() => {
      setResult(null);
    }, 2_500);
  }

  return (
    <button type="button" className="button h-8 px-3" onClick={() => void copy()}>
      <span aria-live="polite">
        {result === 'copied' ? 'Copié' : result === 'refused' ? 'Copie refusée' : label}
      </span>
    </button>
  );
}
