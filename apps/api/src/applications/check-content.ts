import type { ContentIssue, CoverLetter, MasterProfile, TailoredResume } from '@shift/shared';
import { unsupportedIn } from '../facts/evidence.js';
import { buildFacts } from '../facts/facts.js';
import { buildLexicon, type Term } from '../facts/lexicon.js';
import { fold } from '../facts/terms.js';
import type { OfferSnapshot } from './offer-snapshot.js';

export type TailoredContent = { resume: TailoredResume; coverLetter: CoverLetter | null };

type Claim = TailoredResume['summary'][number];

/** Une phrase « offer » ne parle que de l'offre : le modèle choisit ce type, il n'est pas fiable. */
const ABOUT_CANDIDATE =
  /(?<!\p{L})(je|j|me|m|moi|mon|ma|mes|le candidat|la candidate|ce profil)(?!\p{L})/u;

/** Noms de l'offre que le modèle pourrait attribuer à tort au candidat. */
export function offerTerms({ stackTags, title, company }: OfferSnapshot): string[] {
  return [...stackTags, title, ...(company === null ? [] : [company])];
}

/** Sources inconnues, puis noms et nombres que les sources citées ne justifient pas. */
export function claimIssues(
  { text, sourceIds }: Claim,
  known: Map<string, string>,
  lexicon: Term[],
  sameFact: boolean,
): ContentIssue[] {
  const issues: ContentIssue[] = [];
  const sources = sourceIds.flatMap((id) => {
    const source = known.get(id);
    if (source === undefined) issues.push({ text, reason: `source inconnue : ${id}` });
    return source ?? [];
  });
  for (const reason of unsupportedIn(text, sources, lexicon, { sameFact })) {
    issues.push({ text, reason });
  }
  return issues;
}

export function letterIssues(
  coverLetter: CoverLetter | null,
  profile: MasterProfile,
  offer: OfferSnapshot,
): ContentIssue[] {
  const facts = buildFacts(profile);
  const passages = new Map(offer.paragraphs.map(({ id, text }) => [id, text]));
  const lexicon = buildLexicon(profile, offerTerms(offer));
  return (coverLetter?.flat() ?? []).flatMap((sentence) => {
    if (sentence.kind === 'claim') return claimIssues(sentence, facts, lexicon, true);
    if (sentence.kind === 'connective') return [];
    const issues = claimIssues(sentence, passages, lexicon, false);
    if (ABOUT_CANDIDATE.test(fold(sentence.text))) {
      issues.push({ text: sentence.text, reason: 'phrase « offer » qui parle du candidat' });
    }
    return issues;
  });
}

/** Contrôles 2 à 6 de l'ADR-003 ; le premier est la validation du schéma. */
export function checkContent(
  { resume, coverLetter }: TailoredContent,
  profile: MasterProfile,
  offer: OfferSnapshot,
): ContentIssue[] {
  const facts = buildFacts(profile);
  const lexicon = buildLexicon(profile, offerTerms(offer));
  const issues: ContentIssue[] = [];

  const checkSection = (id: string, owners: { id: string }[], bullets: Claim[]) => {
    if (!owners.some((owner) => owner.id === id)) {
      issues.push({ text: id, reason: 'expérience ou projet inconnu' });
    }
    for (const bullet of bullets) {
      issues.push(...claimIssues(bullet, facts, lexicon, true));
      for (const sourceId of bullet.sourceIds) {
        if (sourceId !== id && !sourceId.startsWith(`${id}.`)) {
          issues.push({ text: bullet.text, reason: `source étrangère à ${id} : ${sourceId}` });
        }
      }
    }
  };

  for (const claim of resume.summary) issues.push(...claimIssues(claim, facts, lexicon, true));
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

  return [...issues, ...letterIssues(coverLetter, profile, offer)];
}
