import { createServer } from 'node:http';
import { type MasterProfile, masterProfileSchema, type TailoredResume } from '@shift/shared';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterAll, describe, expect, it } from 'vitest';
import { resumeFileName } from './file-name.js';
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

describe('renderResumeHtml', () => {
  it('rend le même HTML pour les mêmes données, avec les valeurs échappées', () => {
    const html = renderResumeHtml(profile, resume);
    expect(renderResumeHtml(profile, resume)).toBe(html);
    expect(html).not.toContain('<script');
    expect(html).toContain('&lt;script&gt;');
  });
});

describe('PdfRenderer', () => {
  const renderer = new PdfRenderer();
  afterAll(() => renderer.onModuleDestroy());

  it('imprime une page A4 au texte ordonné, avec la police embarquée', async () => {
    const { pdf, pageCount } = await renderer.print(renderResumeHtml(profile, resume));
    const document = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise;
    expect(pageCount).toBe(document.numPages);
    const page = await document.getPage(1);
    const { width, height } = page.getViewport({ scale: 1 });
    expect([Math.round(width), Math.round(height)]).toEqual([595, 842]);

    const { items } = await page.getTextContent();
    const text = items
      .map((item) => ('str' in item ? item.str + (item.hasEOL ? ' ' : '') : ''))
      .join('');
    const expected = [
      'Camille Łukasz',
      'Développeuse efficace.',
      'Acme',
      'Workflow <script>alert(1)</script> & qualité.',
      'Globex',
      'Compétences',
      'Licence informatique',
      'Français (langue maternelle)',
    ];
    const positions = expected.map((part) => text.indexOf(part));
    expect(positions).not.toContain(-1);
    expect(positions).toEqual(positions.toSorted((a, b) => a - b));

    const fonts = pdf.toString('latin1').match(/\/BaseFont \/[\w+-]+/g) ?? [];
    expect(fonts.length).toBeGreaterThan(0);
    expect(fonts.every((font) => font.includes('SourceSans3'))).toBe(true);
  });

  it('compte les pages d’un CV trop long', async () => {
    const bullets = Array.from({ length: 200 }, () => claim('Une réalisation de plus.'));
    const long = { ...resume, experiences: [{ experienceId: 'exp-new', bullets }] };
    const { pageCount } = await renderer.print(renderResumeHtml(profile, long));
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
  expect(resumeFileName(company, title)).toBe(expected);
});
