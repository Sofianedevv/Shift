import type { ResumeDraft } from '@shift/shared';
import { fold } from '../facts/terms.js';

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const PHONE =
  /(?:(?:\+|00)33[\s.]?(?:\(0\))?|0)[\s.]?[1-9](?:[\s.-]?\d{2}){4}(?!\d)|\+\d[\d\s().-]{7,16}\d/g;
/** Une page de profil, pas un dépôt : `github.com/nom`, mais pas `github.com/nom/projet`. */
const PROFILE_LINK =
  /(?:https?:\/\/)?(?:[\w-]+\.)?(?:linkedin\.com\/in\/[\w%-]+|git(?:hub|lab)\.com\/[\w-]+)\/?(?![\w/-])/gi;
const STREET =
  /^.*\b\d{1,4}(?:\s?(?:bis|ter))?,?\s+(?:rue|avenue|av\.|boulevard|bd|chemin|place|all[ée]e|impasse|route|quai|cours)\s.*$/gim;
const TOWN = /\b\d{5}\s+(\p{Lu}[\p{L}'’-]+(?:[ -]\p{Lu}[\p{L}'’-]+)*)/u;
const BIRTH = /^.*\bn[ée]+e?\s+le\b.*$/gim;
const HEADER_LINES = 15;

/**
 * Lit les coordonnées par du code et les retire du texte destiné au modèle (ADR-003). Une forme
 * inconnue reste dans le texte : `notes` signale un nom non reconnu.
 */
export function extractContact(text: string): {
  contact: ResumeDraft['contact'];
  body: string;
  notes: string[];
} {
  const emails = text.match(EMAIL) ?? [];
  const links = [...new Set(text.match(PROFILE_LINK) ?? [])].map((link) =>
    link.replace(/^(?!https?:)/i, 'https://').replace(/\/$/, ''),
  );
  const header = text.split('\n').slice(0, HEADER_LINES).join('\n');
  const fullName = findName(header, [
    ...emails.map((email) => email.split('@')[0] ?? ''),
    ...links,
  ]);
  const town = TOWN.exec(header);

  let body = text
    .replace(EMAIL, '[e-mail]')
    .replace(PROFILE_LINK, '[lien]')
    .replace(PHONE, '[téléphone]')
    .replace(STREET, '[adresse]')
    .replace(BIRTH, '[naissance]');
  if (town) body = body.replaceAll(town[0], '[ville]');
  if (fullName) body = body.replaceAll(fullName, '[nom]');

  return {
    contact: {
      fullName,
      email: emails[0] ?? '',
      phone: text.match(PHONE)?.[0].trim() ?? null,
      location: town?.[1] ?? null,
      links: [...new Set(links)].slice(0, 20),
    },
    body,
    notes: fullName ? [] : ['Nom non reconnu : à saisir dans les coordonnées.'],
  };
}

/** Un nom est une suite de deux à quatre mots de l'en-tête, dont l'un figure dans un identifiant. */
function findName(header: string, identifiers: string[]): string {
  const handles = fold(identifiers.map((id) => id.split('/').at(-1) ?? '').join(' '));
  const candidates = header.split(/\n|\s[-–—|•·]\s|,|\s{3,}/).map((part) => part.trim());
  return (
    candidates.find((candidate) => {
      const words = candidate.split(/\s+/);
      return (
        words.length >= 2 &&
        words.length <= 4 &&
        words.every((word) => /^\p{Lu}[\p{L}'’.-]*$/u.test(word)) &&
        words.some((word) => word.length >= 3 && handles.includes(fold(word)))
      );
    }) ?? ''
  );
}
