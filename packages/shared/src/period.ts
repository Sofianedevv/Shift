type Period = { startDate: string | null; endDate: string | null };

const MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** `2023-01` → `janvier 2023` ; `2023` reste tel quel. */
function formatDate(date: string): string {
  return date.includes('-') ? MONTH.format(new Date(`${date}-01T00:00:00Z`)) : date;
}

export function formatPeriod({ startDate, endDate }: Period): string {
  if (startDate === null) return endDate === null ? 'en cours' : formatDate(endDate);
  if (startDate === endDate) return formatDate(startDate);
  return `${formatDate(startDate)} – ${endDate === null ? 'aujourd’hui' : formatDate(endDate)}`;
}

export function byMostRecent(a: Period, b: Period): number {
  const keyOf = ({ startDate, endDate }: Period) => startDate ?? endDate ?? '';
  return keyOf(b).localeCompare(keyOf(a));
}
