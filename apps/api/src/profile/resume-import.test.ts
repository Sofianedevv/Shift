import { describe, expect, it, vi } from 'vitest';
import type { GenerationRequest } from '../ai/llm.provider.js';
import { extractResume } from './extract-resume.js';
import { extractContact } from './resume-contact.js';
import { readResumePdf } from './resume-pdf-text.js';

const RESUME = `Camille MARTIN
Développeuse web
12 rue des Lilas, 69003 Lyon
06 12 34 56 78 | camille.martin@exemple.fr
linkedin.com/in/camille-martin github.com/cmartin
Expérience
Développeuse React, Acme (Lyon), mars 2021 – aujourd'hui
• Réduction de 40 % du temps de build
avec JavaScript
Stagiaire, Globex, 2019 – 2020
Projet : github.com/cmartin/meteo
Langues : anglais courant, espagnol B1`;

const experience = {
  title: 'Développeuse React',
  company: 'Acme',
  location: 'Lyon',
  startDate: '2021-03',
  endDate: null,
  ongoing: true,
  achievements: ['Réduction de 40 % du temps de build avec JavaScript'],
  stack: ['JavaScript'],
};
const empty = { experiences: [], projects: [], skills: [], education: [], languages: [] };

/** Rend toujours la même réponse, comme un modèle qui persiste dans son erreur. */
function fakeLlm(output: object) {
  const inputs: string[] = [];
  const generate = <T>({ schema, input }: GenerationRequest<T>): Promise<T> => {
    inputs.push(input);
    return Promise.resolve(schema.parse({ ...empty, ...output }));
  };
  return { inputs, llm: { generate } };
}

describe('extractContact', () => {
  it('lit les coordonnées et les retire du texte', () => {
    const { contact, body, notes } = extractContact(RESUME);
    expect(contact).toEqual({
      fullName: 'Camille MARTIN',
      email: 'camille.martin@exemple.fr',
      phone: '06 12 34 56 78',
      location: 'Lyon',
      links: ['https://linkedin.com/in/camille-martin', 'https://github.com/cmartin'],
    });
    expect(notes).toEqual([]);
    for (const secret of ['MARTIN', 'camille', '06 12', 'Lilas', '69003']) {
      expect(body).not.toContain(secret);
    }
    expect(body).toContain('github.com/cmartin/meteo');
  });

  it('ne prend pas un intitulé pour un nom', () => {
    const { contact, notes } = extractContact('Chef de Projet\nProduct Owner\njd@exemple.fr');
    expect(contact.fullName).toBe('');
    expect(notes).toHaveLength(1);
  });
});

describe('extractResume', () => {
  it('garde ce que dit le CV, sans envoyer les coordonnées', async () => {
    const { llm, inputs } = fakeLlm({ experiences: [experience] });
    const draft = await extractResume(llm, RESUME);
    expect(draft.experiences).toEqual([
      {
        title: 'Développeuse React',
        company: 'Acme',
        location: 'Lyon',
        startDate: '2021-03',
        endDate: null,
        achievements: ['Réduction de 40 % du temps de build avec JavaScript'],
        stack: ['JavaScript'],
      },
    ]);
    expect(draft.notes).toEqual([]);
    expect(inputs).toHaveLength(1);
    expect(inputs[0]).not.toContain('MARTIN');
  });

  it('relance le modèle, puis retire et signale une invention', async () => {
    const { llm, inputs } = fakeLlm({
      experiences: [{ ...experience, stack: ['Java', 'JavaScript'], company: 'Google France' }],
      skills: ['Kubernetes'],
    });
    const { experiences, skills, notes } = await extractResume(llm, RESUME);
    expect(inputs).toHaveLength(3);
    expect(experiences[0]).toMatchObject({ company: '', stack: ['JavaScript'] });
    expect(skills).toEqual([]);
    expect(notes.join()).toMatch(/Google France.*Java.*Kubernetes/);
  });

  it('garde l’année seule et retire une date inventée', async () => {
    const internship = { ...experience, title: 'Stagiaire', company: 'Globex', ongoing: false };
    const { llm } = fakeLlm({
      experiences: [
        { ...internship, startDate: '2019', endDate: '2020' },
        { ...internship, startDate: '2019-09', endDate: '2017' },
      ],
      education: [
        { school: 'Globex', degree: 'Stagiaire', startDate: null, endDate: '2020', ongoing: false },
      ],
    });
    const { experiences, education, notes } = await extractResume(llm, RESUME);
    expect(experiences).toEqual([
      expect.objectContaining({ startDate: '2019', endDate: '2020' }),
      expect.objectContaining({ startDate: '2019', endDate: '' }),
    ]);
    expect(education).toEqual([expect.objectContaining({ startDate: null, endDate: '2020' })]);
    expect(notes).toEqual([expect.stringContaining('2019-09'), expect.stringContaining('2017')]);
  });

  it('signale un niveau de langue interprété', async () => {
    const { llm } = fakeLlm({
      languages: [
        { name: 'anglais', level: 'courant' },
        { name: 'espagnol', level: 'B1' },
      ],
    });
    const { languages, notes } = await extractResume(llm, RESUME);
    expect(languages.map(({ level }) => level)).toEqual(['C1', 'B1']);
    expect(notes).toEqual(['anglais : « courant » interprété comme C1, à vérifier']);
  });
});

it('refuse un fichier qui n’est pas un PDF lisible', async () => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  await expect(readResumePdf(Buffer.from('%PDF-1.7 cassé'))).rejects.toThrow('PDF illisible');
});
