'use client';

import { startTransition, useId, useOptimistic } from 'react';
import { saveTheme } from '../lib/actions';
import { type Theme, themeSchema } from '../lib/theme';

const LABELS: Record<Theme, string> = { system: 'Système', light: 'Clair', dark: 'Sombre' };

export function ThemeSelect({ theme }: { theme: Theme }) {
  const id = useId();
  const [current, setCurrent] = useOptimistic(theme);
  return (
    <div className="text-soft flex items-center justify-between gap-2 pl-2 text-xs">
      <label htmlFor={id}>Thème</label>
      <select
        id={id}
        value={current}
        className="control h-8 w-auto px-1.5 py-0"
        onChange={(event) => {
          const next = themeSchema.parse(event.target.value);
          startTransition(async () => {
            setCurrent(next);
            await saveTheme(next);
          });
        }}
      >
        {themeSchema.options.map((option) => (
          <option key={option} value={option}>
            {LABELS[option]}
          </option>
        ))}
      </select>
    </div>
  );
}
