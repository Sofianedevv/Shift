function toFilePart(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '');
}

/** `CV_<Entreprise>_<Poste>.pdf` ; une partie inconnue est omise. */
export function documentFileName(
  kind: 'CV' | 'Lettre',
  company: string | null,
  title: string,
): string {
  const parts = [company ?? '', title].map(toFilePart).filter((part) => part !== '');
  return `${[kind, ...parts].join('_')}.pdf`;
}
