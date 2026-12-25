import { describe, expect, it } from 'vitest';
import { type MasterProfile, masterProfileSchema } from './master-profile.js';

function validProfile() {
  return {
    contact: {
      fullName: 'Camille Test',
      email: 'camille@exemple.fr',
      phone: null,
      location: 'Lyon',
      links: ['https://exemple.fr'],
    },
    experiences: [
      {
        id: 'exp-1',
        company: 'Acme',
        title: 'Développeuse',
        location: null,
        startDate: '2023-01',
        endDate: null as string | null,
        achievements: [
          {
            id: 'achievement-1',
            text: 'Temps de build réduit.',
            metrics: [{ label: 'temps de build', value: -40, unit: '%' }],
          },
        ],
        stack: ['TypeScript'],
      },
    ],
    projects: [],
    skills: [{ id: 'skill-1', name: 'TypeScript' }],
    education: [],
    languages: [{ id: 'lang-1', name: 'Français', level: 'NATIVE' }],
    searchCriteria: {
      contractTypes: ['CDI'],
      remoteModes: [],
      locations: [],
      languages: ['fr'],
      targetTitles: [],
      excludedTitleKeywords: [],
    },
  } satisfies MasterProfile;
}

function errorsOf(input: unknown): string {
  const result = masterProfileSchema.safeParse(input);
  return result.success ? '' : JSON.stringify(result.error.issues);
}

describe('masterProfileSchema', () => {
  it('accepte un profil complet sans le modifier', () => {
    expect(masterProfileSchema.parse(validProfile())).toEqual(validProfile());
  });

  it('refuse un champ inconnu, même imbriqué', () => {
    const profile = validProfile();
    expect(errorsOf({ ...profile, hobby: 'échecs' })).toContain('hobby');
    expect(errorsOf({ ...profile, contact: { ...profile.contact, age: 30 } })).toContain('age');
  });

  it('refuse une section absente', () => {
    expect(errorsOf({ ...validProfile(), experiences: undefined })).toContain('experiences');
  });

  it('refuse deux faits de même identifiant, même dans deux sections', () => {
    const profile = validProfile();
    profile.languages = [{ id: 'exp-1', name: 'Français', level: 'NATIVE' }];
    expect(errorsOf(profile)).toContain('identifiant unique');
  });

  it('refuse deux réalisations de même identifiant dans une expérience', () => {
    const profile = validProfile();
    profile.experiences[0]?.achievements.push({ id: 'achievement-1', text: 'Autre', metrics: [] });
    expect(errorsOf(profile)).toContain('en double');
  });

  it.each(['exp.1', 'Exp-1', ''])('refuse l’identifiant « %s »', (id) => {
    expect(errorsOf({ ...validProfile(), skills: [{ id, name: 'Go' }] })).toContain('skills');
  });

  it.each(['2022-12', '2022', '2023-13', '23'])('refuse la date de fin %s', (endDate) => {
    const profile = validProfile();
    profile.experiences = profile.experiences.map((item) => ({ ...item, endDate }));
    expect(errorsOf(profile)).toContain('endDate');
  });

  it.each(['2023', '2024'])('accepte l’année seule %s comme fin', (endDate) => {
    const profile = validProfile();
    profile.experiences = profile.experiences.map((item) => ({ ...item, endDate }));
    expect(errorsOf(profile)).toBe('');
  });

  it('refuse une métrique qui n’est pas un nombre', () => {
    const profile = validProfile();
    const [experience] = profile.experiences;
    const achievements = [
      { id: 'a-1', text: 'x', metrics: [{ label: 'gain', value: '40', unit: '%' }] },
    ];
    expect(errorsOf({ ...profile, experiences: [{ ...experience, achievements }] })).toContain(
      'value',
    );
  });

  it('relit une version enregistrée avant les critères de langue et d’intitulé visé', () => {
    const profile = validProfile();
    const searchCriteria = {
      ...profile.searchCriteria,
      languages: undefined,
      targetTitles: undefined,
    };
    const parsed = masterProfileSchema.parse({ ...profile, searchCriteria });
    expect(parsed.searchCriteria).toMatchObject({ languages: [], targetTitles: [] });
  });
});
