import type { OfferContent } from '@shift/shared';
import { z } from 'zod';

/** Copie figée de l'offre, citable par paragraphe (ADR-003). */
export const offerSnapshotSchema = z.strictObject({
  title: z.string(),
  company: z.string().nullable(),
  stackTags: z.array(z.string()),
  paragraphs: z.array(z.strictObject({ id: z.string(), text: z.string() })),
});

export type OfferSnapshot = z.infer<typeof offerSnapshotSchema>;

export function snapshotOffer(
  offer: Pick<OfferContent, 'title' | 'company' | 'location' | 'stackTags' | 'descriptionRaw'>,
): OfferSnapshot {
  const { title, company, location, stackTags, descriptionRaw } = offer;
  const heading = [title, company, location, ...stackTags].filter((part) => part !== null);
  const text = descriptionRaw.replace(/<br\s*\/?>|<\/(p|li|ul|ol|div|h\d)>/gi, '\n');
  // Aucune balise ne se ferme après le dernier « > » : l'y chercher bloquerait l'API sur un texte piégé.
  const end = text.lastIndexOf('>') + 1;
  const body = (text.slice(0, end).replace(/<\/?[a-z][^>]*>/gi, '') + text.slice(end))
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
  return {
    title,
    company,
    stackTags,
    paragraphs: [heading.join(', '), ...body].map((text, index) => ({
      id: `offer.p-${String(index + 1)}`,
      text,
    })),
  };
}

const LETTER = '(?:lettres? de motivation|cover letter|motivation letter)';
const MENTIONED = new RegExp(LETTER, 'i');
const NOT_NEEDED = new RegExp(
  `(?:sans|pas (?:besoin )?de|inutile|aucune|\\bno|without)(?: \\S+)? ${LETTER}` +
    `|${LETTER}\\W+(?:est |is |n['’]est )?(?:non|pas|not|facultati|optionnel|optional|inutile)`,
  'i',
);

/** Une lettre facultative ou écartée par l'offre n'est pas une demande. */
export function asksForCoverLetter({ paragraphs }: OfferSnapshot): boolean {
  return paragraphs.some(({ text }) => MENTIONED.test(text) && !NOT_NEEDED.test(text));
}
