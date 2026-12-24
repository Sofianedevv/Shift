import { type OfferLanguage, offerLanguageSchema } from '@shift/shared';

const COMMON_WORDS: Record<OfferLanguage, string> = {
  fr: 'le les des et une dans pour vous nous avec sur est vos notre au',
  en: 'the and of to with for you we our are is will your at',
  de: 'der die das und mit für wir sie ist den ein eine zu im',
  es: 'el los las y para con una que por del en nuestro tu se',
};
const MIN_HITS = 5;

/** Rend `null` si le texte est trop court, ou mêle deux langues. */
export function detectLanguage(text: string): OfferLanguage | null {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const ranking = offerLanguageSchema.options
    .map((language) => {
      const common = new Set(COMMON_WORDS[language].split(' '));
      return { language, hits: words.filter((word) => common.has(word)).length };
    })
    .sort((a, b) => b.hits - a.hits);
  const [best, second] = ranking;
  if (!best || !second || best.hits < MIN_HITS || best.hits < 2 * second.hits) return null;
  return best.language;
}
