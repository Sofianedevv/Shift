export function Kbd({ children }: { children: string }) {
  return (
    <kbd className="border-line bg-card text-soft inline-flex h-5 min-w-5 items-center justify-center rounded border px-1 font-mono text-[11px]">
      {children}
    </kbd>
  );
}
