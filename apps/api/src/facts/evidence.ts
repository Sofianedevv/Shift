import type { Term } from './lexicon.js';
import { fold, mentions } from './terms.js';

const NUMBER_WORDS: Record<string, string> = {
  deux: '2',
  trois: '3',
  quatre: '4',
  cinq: '5',
  six: '6',
  sept: '7',
  huit: '8',
  dix: '10',
  douze: '12',
  quinze: '15',
  vingt: '20',
  trente: '30',
  quarante: '40',
  cinquante: '50',
  cent: '100',
  mille: '1000',
};

/** `1 200` et `1,2k` → `1200` ; `40 %` et `quarante pour cent` → `40%`. */
export function numbersIn(text: string): Set<string> {
  const normalized = fold(text)
    .replace(/pour\s?cents?(?!\p{L})/gu, '%')
    .replace(/\p{L}+/gu, (word) => NUMBER_WORDS[word] ?? word);
  const pattern =
    /(?<![\p{L}\p{N}.,])(\d+(?: \d{3}(?!\d))*(?:[.,]\d+)?)(?:\s?(%|[km](?=[€$]|(?!\p{L}))))?/gu;
  const numbers = new Set<string>();
  for (const [, digits = '', unit] of normalized.matchAll(pattern)) {
    const value = Number(digits.replaceAll(' ', '').replace(',', '.'));
    const scale = unit === 'k' ? 1_000 : unit === 'm' ? 1_000_000 : 1;
    numbers.add(`${String(value * scale)}${unit === '%' ? '%' : ''}`);
  }
  return numbers;
}

/** Mots qui ressemblent à un nom : majuscule hors début de phrase, sigle ou nom technique. */
function namesIn(text: string): string[] {
  return [...text.matchAll(/\p{L}[\p{L}\p{N}.+#-]*/gu)].flatMap((match) => {
    const name = match[0].replace(/[.-]+$/, '');
    const startsSentence = /(^|[.!?:;•]\s+)[«"“(\s]*$/u.test(text.slice(0, match.index));
    const isName = startsSentence ? /^.+[\p{Lu}\p{N}]/u.test(name) : /\p{Lu}/u.test(name);
    return isName && name.length > 1 ? [name] : [];
  });
}

export function termsIn(text: string, lexicon: Term[]): Term[] {
  const known = lexicon.filter((term) => term.some((alias) => mentions(text, alias)));
  const written = known.flat().filter((alias) => mentions(text, alias));
  const others = namesIn(text).filter((name) => !written.some((alias) => mentions(alias, name)));
  return [...known, ...others.map((name) => [name])];
}

export function supports(source: string, term: Term): boolean {
  return term.some((alias) => mentions(source, alias));
}

/**
 * Motifs pour lesquels `sources` ne justifient pas `text` (contrôles 4 et 5 de l'ADR-003). Avec
 * `sameFact`, un nombre et les termes de la phrase doivent venir d'une même source.
 */
export function unsupportedIn(
  text: string,
  sources: string[],
  lexicon: Term[],
  { sameFact }: { sameFact: boolean },
): string[] {
  const terms = termsIn(text, lexicon);
  const missing = terms.filter((term) => !sources.some((source) => supports(source, term)));
  const reasons = new Set(missing.map(([name = '']) => `« ${name} » absent des sources citées`));

  for (const number of numbersIn(text)) {
    const holders = sources.filter((source) => numbersIn(source).has(number));
    if (holders.length === 0) {
      reasons.add(`nombre ${number} absent des sources citées`);
    } else if (
      sameFact &&
      missing.length === 0 &&
      !holders.some((source) => terms.every((term) => supports(source, term)))
    ) {
      reasons.add(`nombre ${number} et termes associés issus de faits différents`);
    }
  }
  return [...reasons];
}
