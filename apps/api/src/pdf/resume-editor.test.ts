import { readFileSync } from 'node:fs';
import { type MasterProfile, masterProfileSchema } from '@shift/shared';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PdfRenderer } from './pdf-renderer.js';
import { ResumeEditor } from './resume-editor.js';

const BUILD = 'Mise en place de l’intégration continue avec Docker pour toute l’équipe produit';
const SUMMARY =
  'Développeuse avec cinq ans de pratique, passionnée par la qualité du code et les interfaces utiles, à l’aise du besoin jusqu’à la mise en production.';

const profile: MasterProfile = masterProfileSchema.parse({
  contact: {
    fullName: 'Camille Martin',
    email: 'c@exemple.fr',
    phone: null,
    location: 'Lyon',
    links: [],
  },
  experiences: [
    {
      id: 'exp-1',
      company: 'Acme',
      title: 'Développeuse',
      location: null,
      startDate: '2021',
      endDate: null,
      stack: ['Docker'],
      achievements: [{ id: 'achievement-1', text: BUILD, metrics: [] }],
    },
  ],
  projects: [],
  skills: ['Java', 'React', 'TypeScript', 'Docker'].map((name, index) => ({
    id: `skill-${String(index + 1)}`,
    name,
  })),
  education: [],
  languages: [],
  searchCriteria: { contractTypes: [], remoteModes: [], locations: [], excludedTitleKeywords: [] },
});

const HTML = `<style>
  body { font: 12px Arial; width: 480px } .head { text-align: center } h1 { font-size: 24px }
  .title { font-size: 16px; font-weight: bold; color: #1d5c45 }
</style>
<div class="head"><h1>Camille MARTIN</h1><p class="title">Développeuse Full Stack</p>
<p>Lyon · c@exemple.fr</p></div>
<h2>Profil</h2><p>${SUMMARY}</p>
<p><b>Outils :</b> Java, React, TypeScript, Docker</p>
<h2>Expérience</h2><h3>Développeuse, Acme</h3><p>2021 – aujourd’hui</p>
<ul><li>${BUILD}</li></ul><p>Zone React Type : jamais modifiée</p>`;

async function textOf(file: Uint8Array): Promise<string> {
  const loading = getDocument({ data: new Uint8Array(file), verbosity: 0 });
  const page = await (await loading.promise).getPage(1);
  const { items } = await page.getTextContent();
  await loading.destroy();
  return items
    .map((item) => ('str' in item ? item.str + (item.hasEOL ? ' ' : '') : ''))
    .join('')
    .replace(/\s+/g, ' ');
}

describe('ResumeEditor', () => {
  const renderer = new PdfRenderer();
  let source: Uint8Array;
  let editor: ResumeEditor;
  beforeAll(async () => {
    source = (await renderer.print(HTML)).pdf;
    editor = await ResumeEditor.open(source, profile);
  });
  afterAll(async () => {
    editor.close();
    await renderer.onModuleDestroy();
  });

  it('repère le titre, l’accroche, les compétences et les réalisations, et rien d’autre', () => {
    expect(editor.zones.map(({ id, text }) => [id, text]).toSorted()).toEqual([
      ['cv.headline', 'Développeuse Full Stack'],
      ['cv.skills-1', 'Java, React, TypeScript, Docker'],
      ['cv.summary', SUMMARY],
      ['exp-1.achievement-1', BUILD],
    ]);
  });

  it('refuse un texte trop long ou un caractère absent de la police', () => {
    const zoneId = 'exp-1.achievement-1';
    expect(editor.misfit({ zoneId, text: `${BUILD} ${BUILD} ${BUILD}` })).toContain('trop long');
    expect(editor.misfit({ zoneId, text: 'Docker 株' })).toContain('株');
    expect(editor.misfit({ zoneId: 'exp-1', text: 'Docker' })).toContain('inconnue');
  });

  // La police grasse du titre n'a ni « y », ni « · » ; la normale les a.
  it('remplace les textes à leur place, dans l’ordre de lecture, et garde le reste', async () => {
    const changed = editor
      .apply([
        { zoneId: 'cv.headline', text: 'Développeuse React · TypeScript' },
        { zoneId: 'cv.skills-1', text: 'React, TypeScript, Java, Docker' },
        { zoneId: 'exp-1.achievement-1', text: 'Docker pour toute l’équipe produit' },
      ])
      .slice();
    const expected = (await textOf(source))
      .replace('Développeuse Full Stack', 'Développeuse React · TypeScript')
      .replace('Java, React, TypeScript, Docker', 'React, TypeScript, Java, Docker')
      .replace(BUILD, 'Docker pour toute l’équipe produit');
    expect(await textOf(changed)).toBe(expected);
  });

  // « ft » est un seul dessin dans cette police : ses deux lettres ont la même position.
  it('ne coupe pas une ligne à une ligature et garde le libellé qui la contient', async () => {
    const font = readFileSync('assets/fonts/source-sans-3-latin-400-normal.woff2', 'base64');
    const { pdf } = await renderer.print(`<style>
      @font-face { font-family: S; src: url(data:font/woff2;base64,${font}) }
      body { font: 12px S } p { margin: 0 }</style>
      <p>Outils : Java, React, Docker</p><p>Soft : Docker, TypeScript, React</p>`);
    const ligatures = await ResumeEditor.open(pdf, profile);
    expect(ligatures.zones.map(({ text }) => text)).toEqual([
      'Java, React, Docker',
      'Docker, TypeScript, React',
    ]);
    const changed = ligatures.apply([{ zoneId: 'cv.skills-2', text: 'React, TypeScript, Docker' }]);
    ligatures.close();
    expect((await textOf(changed)).trim()).toBe(
      'Outils : Java, React, Docker Soft : React, TypeScript, Docker',
    );
  });
});
