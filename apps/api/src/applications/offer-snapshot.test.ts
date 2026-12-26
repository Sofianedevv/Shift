import { expect, it } from 'vitest';
import { asksForCoverLetter, snapshotOffer } from './offer-snapshot.js';

const snapshot = (descriptionRaw: string) =>
  snapshotOffer({ title: 'Dev', company: null, location: 'Lyon', stackTags: [], descriptionRaw });

it('numérote les paragraphes et retire les balises', () => {
  expect(snapshot('<p>Une <b>équipe</b></p><ul><li>Go</li></ul>\n\nFin').paragraphs).toEqual([
    { id: 'offer.p-1', text: 'Dev, Lyon' },
    { id: 'offer.p-2', text: 'Une équipe' },
    { id: 'offer.p-3', text: 'Go' },
    { id: 'offer.p-4', text: 'Fin' },
  ]);
});

it('garde le texte d’une balise jamais fermée, sans bloquer sur un texte piégé', () => {
  expect(snapshot('<p>Réponse <b>sous</b> <une heure').paragraphs[1]?.text).toBe(
    'Réponse sous <une heure',
  );
  const trap = '<a'.repeat(200_000);
  expect(snapshot(trap).paragraphs[1]?.text).toBe(trap);
});

it.each([
  ['Envoyez CV et lettre de motivation.', true],
  ['Please attach a cover letter.', true],
  ['Lettre de motivation obligatoire, non négociable.', true],
  ['Postulez avec votre CV.', false],
  ['Pas de lettre de motivation !', false],
  ['Candidature sans lettre de motivation', false],
  ['Lettre de motivation (facultative)', false],
  ['La lettre de motivation n’est pas nécessaire', false],
  ['No cover letter needed', false],
  ['Cover letter is optional', false],
])('« %s » → lettre demandée : %s', (text, expected) => {
  expect(asksForCoverLetter(snapshot(text))).toBe(expected);
});
