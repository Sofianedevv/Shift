/** Emplacements du contenu à venir ; `heights` donne la hauteur de chaque bloc en pixels. */
export function Skeleton({ label, heights }: { label: string; heights: number[] }) {
  return (
    <div role="status">
      <p className="text-soft">{label}</p>
      <div aria-hidden className="mt-6 grid gap-3">
        {heights.map((height, index) => (
          <div key={index} className="bg-raised rounded-xl" style={{ height }} />
        ))}
      </div>
    </div>
  );
}
