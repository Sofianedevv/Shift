'use client';

import { useState } from 'react';
import { Icon } from './icon';

const RESULTS = { copied: 'Copié', refused: 'Copie refusée' };

/** Avec `label`, un bouton nommé ; avec `name`, une icône seule qui copie cette valeur. */
export function CopyButton({
  text,
  className = '',
  ...props
}: { text: string; className?: string } & ({ label: string } | { name: string })) {
  const [result, setResult] = useState<keyof typeof RESULTS | null>(null);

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

  const icon = <Icon name={result === 'copied' ? 'check' : result ? 'close' : 'copy'} />;
  const onClick = () => void copy();
  return 'label' in props ? (
    <button type="button" className={`button ${className}`} onClick={onClick}>
      {icon}
      <span aria-live="polite">{result ? RESULTS[result] : props.label}</span>
    </button>
  ) : (
    <button
      type="button"
      title={`Copier : ${props.name}`}
      className={`button button-quiet size-8 px-0 ${className}`}
      onClick={onClick}
    >
      {icon}
      <span aria-live="polite" className="sr-only">
        {result ? RESULTS[result] : `Copier : ${props.name}`}
      </span>
    </button>
  );
}
