export function fold(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * Cherche un mot entier : « Java » n'est ni dans « JavaScript », ni « C » dans « C++ ». Un nom d'une
 * ou deux lettres exige la même casse, sinon « C » serait dans « c'est ».
 */
export function mentions(text: string, term: string): boolean {
  const isShort = term.length <= 2;
  const [haystack, needle] = isShort ? [text, term] : [fold(text), fold(term)];
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const end = isShort ? "[\\p{L}\\p{N}+#&'’]" : '[\\p{L}\\p{N}+#]';
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?!${end})`, 'u').test(haystack);
}
