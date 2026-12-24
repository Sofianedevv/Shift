import type { ApplicationContent, ContentIssue, MasterProfile } from '@shift/shared';
import { unsupportedIn } from '../facts/evidence.js';
import { buildFacts } from '../facts/facts.js';
import { buildLexicon } from '../facts/lexicon.js';
import { fold } from '../facts/terms.js';
import type { OfferSnapshot } from './offer-snapshot.js';

type Claim = ApplicationContent['resume']['summary'][number];

/** Une phrase « offer » ne parle que de l'offre : le modèle choisit ce type, il n'est pas fiable. */
const ABOUT_CANDIDATE =
  /(?<!\p{L})(je|j|me|m|moi|mon|ma|mes|le candidat|la candidate|ce profil)(?!\p{L})/u;

/** Contrôles 2 à 6 de l'ADR-003 ; le premier est la validation du schéma. */
export function checkContent(
  { resume, coverLetter }: ApplicationContent,
  profile: MasterProfile,
  offer: OfferSnapshot,
): ContentIssue[] {
  const facts = buildFacts(profile);
  const passages = new Map(offer.paragraphs.map(({ id, text }) => [id, text]));
  const lexicon = buildLexicon(profile, [
    ...offer.stackTags,
    offer.title,
    ...(offer.company === null ? [] : [offer.company]),
  ]);
  const issues: ContentIssue[] = [];

  const checkSentence = (
    { text, sourceIds }: Claim,
    known: Map<string, string>,
    sameFact: boolean,
  ) => {
    const sources = sourceIds.flatMap((id) => {
      const source = known.get(id);
      if (source === undefined) issues.push({ text, reason: `source inconnue : ${id}` });
      return source ?? [];
    });
    for (const reason of unsupportedIn(text, sources, lexicon, { sameFact })) {
      issues.push({ text, reason });
    }
  };

  const checkSection = (id: string, owners: { id: string }[], bullets: Claim[]) => {
    if (!owners.some((owner) => owner.id === id)) {
      issues.push({ text: id, reason: 'expérience ou projet inconnu' });
    }
    for (const bullet of bullets) {
      checkSentence(bullet, facts, true);
      for (const sourceId of bullet.sourceIds) {
        if (sourceId !== id && !sourceId.startsWith(`${id}.`)) {
          issues.push({ text: bullet.text, reason: `source étrangère à ${id} : ${sourceId}` });
        }
      }
    }
  };

  for (const claim of resume.summary) checkSentence(claim, facts, true);
  for (const { experienceId, bullets } of resume.experiences) {
    checkSection(experienceId, profile.experiences, bullets);
  }
  for (const { projectId, bullets } of resume.projects) {
    checkSection(projectId, profile.projects, bullets);
  }
  for (const id of resume.skillIds) {
    if (!profile.skills.some((skill) => skill.id === id)) {
      issues.push({ text: id, reason: 'compétence inconnue' });
    }
  }

  const used = [
    ...resume.experiences.map(({ experienceId }) => experienceId),
    ...resume.projects.map(({ projectId }) => projectId),
    ...resume.skillIds,
  ];
  for (const id of new Set(used.filter((value, index) => used.indexOf(value) !== index))) {
    issues.push({ text: id, reason: 'élément présent deux fois' });
  }
  if (profile.experiences.length > 0 && resume.experiences.length === 0) {
    issues.push({ text: 'experiences', reason: 'aucune expérience retenue' });
  }

  for (const sentence of coverLetter?.flat() ?? []) {
    if (sentence.kind === 'claim') checkSentence(sentence, facts, true);
    if (sentence.kind === 'offer') {
      checkSentence(sentence, passages, false);
      if (ABOUT_CANDIDATE.test(fold(sentence.text))) {
        issues.push({ text: sentence.text, reason: 'phrase « offer » qui parle du candidat' });
      }
    }
  }
  return issues;
}
