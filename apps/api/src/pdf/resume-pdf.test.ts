import { createServer } from 'node:http';
import {
  type CoverLetter,
  type MasterProfile,
  masterProfileSchema,
  resumeDesignSchema,
  type TailoredResume,
} from '@shift/shared';
import { getDocument, type PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterAll, describe, expect, it } from 'vitest';
import { documentFileName } from './file-name.js';
import { printOnePage } from './fit-resume.js';
import { renderLetterHtml } from './letter-template.js';
import { PdfRenderer } from './pdf-renderer.js';
import { renderResumeHtml } from './resume-template.js';

const profile: MasterProfile = masterProfileSchema.parse({
  contact: {
    fullName: 'Camille Łukasz',
    email: 'camille@exemple.fr',
    phone: '06 00 00 00 00',
    location: 'Lyon',
    links: ['https://exemple.fr/camille'],
  },
  experiences: [
    {
      id: 'exp-old',
      company: 'Globex',
      title: 'Stagiaire',
      location: null,
      startDate: '2020-01',
      endDate: '2020-06',
      stack: [],
      achievements: [],
    },
    {
      id: 'exp-new',
      company: 'Acme',
      title: 'Développeuse',
      location: 'Lyon',
      startDate: '2021-03',
      endDate: null,
      stack: ['TypeScript'],
      achievements: [],
    },
  ],
  projects: [],
  skills: [{ id: 'skill-1', name: 'TypeScript' }],
  education: [
    {
      id: 'edu-1',
      school: 'Université Lyon 1',
      degree: 'Licence informatique',
      startDate: '2017-09',
      endDate: '2020-06',
    },
  ],
  languages: [{ id: 'lang-1', name: 'Français', level: 'NATIVE' }],
  searchCriteria: { contractTypes: [], remoteModes: [], locations: [], excludedTitleKeywords: [] },
});

const claim = (text: string) => ({ text, sourceIds: ['exp-new'] });
const resume: TailoredResume = {
  summary: [claim('Développeuse efficace.')],
  experiences: [
    { experienceId: 'exp-old', bullets: [claim('Première mission.')] },
    { experienceId: 'exp-new', bullets: [claim('Workflow <script>alert(1)</script> & qualité.')] },
  ],
  projects: [],
  skillIds: ['skill-1'],
};

const letter: CoverLetter = [
  [{ kind: 'connective', text: 'Madame, Monsieur,' }],
  [
    { kind: 'claim', text: 'Je développe <b>vite</b>.', sourceIds: ['exp-new'] },
    { kind: 'offer', text: 'Vous cherchez un profil TypeScript.', sourceIds: ['offer.p-1'] },
  ],
];

async function textOf(page: PDFPageProxy): Promise<string> {
  const { items } = await page.getTextContent();
  return items.map((item) => ('str' in item ? item.str + (item.hasEOL ? ' ' : '') : '')).join('');
}

function expectInOrder(text: string, expected: string[]): void {
  const positions = expected.map((part) => text.indexOf(part));
  expect(positions).not.toContain(-1);
  expect(positions).toEqual(positions.toSorted((a, b) => a - b));
}

describe('renderResumeHtml', () => {
  it('rend le même HTML pour les mêmes données, avec les valeurs échappées', () => {
    const html = renderResumeHtml(profile, resume, 'CLASSIC');
    expect(renderResumeHtml(profile, resume, 'CLASSIC')).toBe(html);
    expect(html).not.toContain('<script');
    expect(html).toContain('&lt;script&gt;');
  });
});

describe('PdfRenderer', () => {
  const renderer = new PdfRenderer();
  afterAll(() => renderer.onModuleDestroy());

  it.each(resumeDesignSchema.options)(
    'imprime une page A4 au texte ordonné, avec la police embarquée : %s',
    async (design) => {
      const { pdf, pageCount } = await renderer.print(renderResumeHtml(profile, resume, design));
      const document = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise;
      expect(pageCount).toBe(document.numPages);
      const page = await document.getPage(1);
      const { width, height } = page.getViewport({ scale: 1 });
      expect([Math.round(width), Math.round(height)]).toEqual([595, 842]);

      expectInOrder(await textOf(page), [
        'Camille Łukasz',
        'Profil',
        'Développeuse efficace.',
        'Expérience',
        'Acme',
        'Workflow <script>alert(1)</script> & qualité.',
        'Globex',
        'Compétences',
        'Formation',
        'Licence informatique',
        'Langues',
        'Français (langue maternelle)',
      ]);

      const fonts = pdf.toString('latin1').match(/\/BaseFont \/[\w+-]+/g) ?? [];
      expect(fonts.length).toBeGreaterThan(0);
      expect(fonts.every((font) => font.includes('SourceSans3'))).toBe(true);
    },
  );

  it('imprime la lettre relue, entre les coordonnées et la signature', async () => {
    const offer = { title: 'Développeur R&D', company: 'Globex' };
    const { pdf, pageCount } = await renderer.print(
      renderLetterHtml(profile, letter, offer, 'MODERN'),
    );
    expect(pageCount).toBe(1);
    const document = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise;
    const text = await textOf(await document.getPage(1));
    expectInOrder(text, [
      'camille@exemple.fr',
      'Globex',
      'Objet : candidature au poste « Développeur R&D »',
      'Madame, Monsieur,',
      'Je développe <b>vite</b>. Vous cherchez un profil TypeScript.',
    ]);
    expect(text.trimEnd().endsWith('Camille Łukasz')).toBe(true);
  });

  it.each(resumeDesignSchema.options)(
    'tient sur une page sans rien omettre : %s',
    async (design) => {
      const texts = Array.from(
        { length: 24 },
        (_, index) =>
          `Réalisation ${String(index)}. ${'Service livré, suivi et documenté avec soin. '.repeat(3)}`,
      );
      const long = {
        ...resume,
        experiences: [{ experienceId: 'exp-new', bullets: texts.map(claim) }],
      };
      const { pdf } = await printOnePage(renderer, profile, long, design);
      const document = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise;
      expect(document.numPages).toBe(1);
      expectInOrder(await textOf(await document.getPage(1)), [
        ...texts.map((_, index) => `Réalisation ${String(index)}.`),
        'Français (langue maternelle)',
      ]);
    },
  );

  it('échoue plutôt que de couper un CV illisible sur une page', async () => {
    const bullets = Array.from({ length: 300 }, () => claim('Une réalisation de plus.'));
    const long = { ...resume, experiences: [{ experienceId: 'exp-new', bullets }] };
    await expect(printOnePage(renderer, profile, long, 'CLASSIC')).rejects.toThrow('une page');
  });

  it('compte les pages d’un CV trop long', async () => {
    const bullets = Array.from({ length: 200 }, () => claim('Une réalisation de plus.'));
    const long = { ...resume, experiences: [{ experienceId: 'exp-new', bullets }] };
    const { pageCount } = await renderer.print(renderResumeHtml(profile, long, 'CLASSIC'));
    expect(pageCount).toBeGreaterThan(2);
  });

  it('bloque le réseau et les scripts', async () => {
    let requests = 0;
    const server = createServer((_request, response) => {
      requests++;
      response.end();
    }).listen(0, '127.0.0.1');
    const { port } = await new Promise<{ port: number }>((resolve, reject) => {
      server.once('listening', () => {
        const address = server.address();
        if (address !== null && typeof address === 'object') resolve(address);
        else reject(new Error('port inconnu'));
      });
    });
    const url = `http://127.0.0.1:${String(port)}/`;
    await renderer.print(`<img src="${url}"><script>fetch("${url}")</script>`);
    server.close();
    expect(requests).toBe(0);
  });
});

it.each([
  ['Société Générale', 'Développeur·se C++ / Go', 'CV_Societe-Generale_Developpeur-se-C-Go.pdf'],
  [null, '../../etc', 'CV_etc.pdf'],
  ['株式会社', '開発', 'CV.pdf'],
])('nomme le fichier pour %s, %s', (company, title, expected) => {
  expect(documentFileName('CV', company, title)).toBe(expected);
});
