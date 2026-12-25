import { expect, it } from 'vitest';
import { pdfDisposition } from './disposition.js';

it('encode les accents et l’apostrophe du nom', () => {
  expect(pdfDisposition('inline', "CV d'Été.pdf")).toBe(
    "inline; filename*=UTF-8''CV%20d%27%C3%89t%C3%A9.pdf",
  );
});
