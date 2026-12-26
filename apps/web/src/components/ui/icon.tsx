/** Un seul jeu, tracé pour une grille de 16 px. */
const PATHS = {
  back: 'M9.75 3.5 5.25 8l4.5 4.5',
  briefcase:
    'M3.25 5h9.5c.55 0 1 .45 1 1v6.25c0 .55-.45 1-1 1h-9.5c-.55 0-1-.45-1-1V6c0-.55.45-1 1-1ZM5.75 5V3.75c0-.55.45-1 1-1h2.5c.55 0 1 .45 1 1V5M2.25 8.75h11.5',
  check: 'm3.25 8.5 3.25 3.25 6.25-7.5',
  chevron: 'm4 6.25 4 4 4-4',
  close: 'm4 4 8 8M12 4l-8 8',
  copy: 'M6.75 5.75h5.5c.55 0 1 .45 1 1v5.5c0 .55-.45 1-1 1h-5.5c-.55 0-1-.45-1-1v-5.5c0-.55.45-1 1-1ZM10.25 5.75v-2c0-.55-.45-1-1-1h-5.5c-.55 0-1 .45-1 1v5.5c0 .55.45 1 1 1h2',
  download: 'M8 2.5v7.75M4.75 7.25 8 10.5l3.25-3.25M3 13.5h10',
  external:
    'M9.5 2.75h3.75V6.5M13 3 7.5 8.5M11.25 9.5v2.75c0 .55-.45 1-1 1h-6.5c-.55 0-1-.45-1-1v-6.5c0-.55.45-1 1-1H6.5',
  filter: 'M2.5 4.5h11M4.5 8h7M6.5 11.5h3',
  heart:
    'M8 13.25 3.1 8.4a3.05 3.05 0 0 1 0-4.35 3.1 3.1 0 0 1 4.35 0L8 4.6l.55-.55a3.1 3.1 0 0 1 4.35 0 3.05 3.05 0 0 1 0 4.35L8 13.25Z',
  home: 'M2.5 7.25 8 2.75l5.5 4.5M4 6.25v6c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-6M6.75 13.25v-3.5h2.5v3.5',
  menu: 'M2.5 4.5h11M2.5 8h11M2.5 11.5h11',
  minus: 'M4 8h8',
  moon: 'M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5Z',
  pause: 'M5.5 3.5v9M10.5 3.5v9',
  pin: 'M8 14c2.9-2.75 4.5-5.05 4.5-7.2a4.5 4.5 0 1 0-9 0C3.5 8.95 5.1 11.25 8 14ZM8 8.4a1.65 1.65 0 1 0 0-3.3 1.65 1.65 0 0 0 0 3.3Z',
  play: 'M5 3.25v9.5L12.5 8 5 3.25Z',
  plus: 'M8 3.5v9M3.5 8h9',
  refresh: 'M13.25 8a5.25 5.25 0 1 1-1.55-3.7l1.55 1.45M13.25 2.75v3h-3',
  search: 'M7.25 11.5a4.25 4.25 0 1 0 0-8.5 4.25 4.25 0 0 0 0 8.5ZM10.25 10.25l3.25 3.25',
  send: 'M13.5 2.5 7.25 8.75M13.5 2.5l-4 11-2.25-4.75L2.5 6.5l11-4Z',
  sun: 'M8 10.75a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5ZM8 1.75v1M8 13.25v1M1.75 8h1M13.25 8h1M3.6 3.6l.7.7M11.7 11.7l.7.7M12.4 3.6l-.7.7M4.3 11.7l-.7.7',
  user: 'M8 7.75a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM3 13.25c.6-2.15 2.6-3.25 5-3.25s4.4 1.1 5 3.25',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      className={`size-4 shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
