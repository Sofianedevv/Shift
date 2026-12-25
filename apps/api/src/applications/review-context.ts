import {
  formatPeriod,
  type ApplicationContent,
  type ApplicationView,
  type MasterProfile,
  type QueuedApplication,
} from '@shift/shared';
import { buildFacts } from '../facts/facts.js';
import type { OfferSnapshot } from './offer-snapshot.js';

/** De quoi relire chaque phrase à côté des faits qu'elle cite (étape 5 de l'ADR-003). */
export function reviewContext(
  content: ApplicationContent | null,
  profile: MasterProfile,
  offer: OfferSnapshot,
): Pick<ApplicationView['revision'], 'sources' | 'headings'> {
  if (content === null) return { sources: {}, headings: {} };
  const { resume, edits, coverLetter } = content;
  const known = new Map([
    ...buildFacts(profile),
    ...offer.paragraphs.map(({ id, text }) => [id, text] as const),
    ...(edits ?? []).map(({ zoneId, before }) => [zoneId, before] as const),
  ]);
  const cited = new Set([
    ...(resume?.skillIds ?? []),
    ...[
      ...(resume?.summary ?? []),
      ...[...(resume?.experiences ?? []), ...(resume?.projects ?? [])].flatMap(
        ({ bullets }) => bullets,
      ),
      ...(edits ?? []),
      ...(coverLetter?.flat().filter((sentence) => sentence.kind !== 'connective') ?? []),
    ].flatMap(({ sourceIds }) => sourceIds),
  ]);
  const headings: ApplicationView['revision']['headings'] = {};
  for (const { id, title, company, ...period } of profile.experiences) {
    headings[id] = { title: `${title}, ${company}`, period: formatPeriod(period) };
  }
  for (const { id, name } of profile.projects) headings[id] = { title: name, period: '' };
  return {
    sources: Object.fromEntries([...known].filter(([id]) => cited.has(id))),
    headings,
  };
}

/** Message d'accompagnement et réponses courantes : uniquement des champs du CV maître et de l'offre. */
export function sendingKit(
  profile: MasterProfile,
  offer: { title: string; company: string | null },
): Pick<QueuedApplication, 'email' | 'answers'> {
  const { contact, experiences, education, languages } = profile;
  const facts = buildFacts(profile);
  const signature = [contact.fullName, contact.phone, contact.email].filter(
    (line) => line !== null,
  );
  const recipient = offer.company === null ? '' : ` chez ${offer.company}`;
  const current = experiences.filter(({ endDate }) => endDate === null);
  const lines = (values: (string | null | undefined)[]) =>
    values.filter((value) => value !== null && value !== undefined).join('\n');
  const answers = [
    { label: 'Nom complet', value: contact.fullName },
    { label: 'E-mail', value: contact.email },
    { label: 'Téléphone', value: lines([contact.phone]) },
    { label: 'Lieu', value: lines([contact.location]) },
    { label: 'Liens', value: lines(contact.links) },
    {
      label: 'Poste actuel',
      value: lines(current.map(({ title, company }) => `${title}, ${company}`)),
    },
    { label: 'Formation', value: lines(education.map(({ id }) => facts.get(id))) },
    { label: 'Langues', value: lines(languages.map(({ id }) => facts.get(id))) },
  ];
  return {
    email: {
      subject: `Candidature : ${offer.title}`,
      body: [
        'Bonjour,',
        `Je vous adresse ma candidature pour le poste « ${offer.title} »${recipient}. Mon CV est joint à ce message.`,
        'Je me tiens à votre disposition pour un entretien.',
        `Cordialement,\n${signature.join('\n')}`,
      ].join('\n\n'),
    },
    answers: answers.filter(({ value }) => value !== ''),
  };
}
