import type { TextSegment } from '@shift/shared';
import { termFor } from '../facts/lexicon.js';
import { mentions } from '../facts/terms.js';

/** Découpe un texte pour y signaler les compétences acquises et celles qui manquent. */
export function annotate(text: string, matched: string[], missing: string[]): TextSegment[] {
  const marks = new Map<string, TextSegment['mark']>([
    ...missing.flatMap(termFor).map((alias) => [alias.toLowerCase(), 'missing'] as const),
    ...matched.flatMap(termFor).map((alias) => [alias.toLowerCase(), 'matched'] as const),
  ]);
  const aliases = [...matched, ...missing]
    .flatMap(termFor)
    .filter((alias) => mentions(text, alias));
  if (aliases.length === 0) return [{ text, mark: null }];

  // Le plus long d'abord : « React Native » avant « React ».
  const pattern = aliases
    .toSorted((a, b) => b.length - a.length)
    .map((alias) => alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  const words = new RegExp(`(?<![\\p{L}\\p{N}])(${pattern})(?![\\p{L}\\p{N}+#])`, 'giu');
  const segments: TextSegment[] = [];
  let end = 0;
  for (const { 0: word, index } of text.matchAll(words)) {
    // Même règle que `mentions` : un nom d'une ou deux lettres exige sa casse et n'est pas élidé.
    const next = text.charAt(index + word.length);
    if (word.length <= 2 && (!aliases.includes(word) || /[&'’]/.test(next))) continue;
    if (index > end) segments.push({ text: text.slice(end, index), mark: null });
    segments.push({ text: word, mark: marks.get(word.toLowerCase()) ?? null });
    end = index + word.length;
  }
  if (end < text.length) segments.push({ text: text.slice(end), mark: null });
  return segments;
}
