/** Touche Maj (« Shift ») ; même dessin que l'icône d'onglet, `app/icon.svg`. */
export function LogoMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`size-6 shrink-0 ${className}`}>
      <rect width="24" height="24" rx="6" className="fill-accent" />
      <path
        d="M12 5 5.5 12H9v6.5h6V12h3.5Z"
        strokeWidth="1.5"
        strokeLinejoin="round"
        className="fill-on-accent stroke-on-accent"
      />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="text-ink flex items-center gap-2 text-base font-semibold">
      <LogoMark />
      Shift
    </span>
  );
}
