import type { CoverLetter, MasterProfile, ResumeDesign } from '@shift/shared';
import { escape, renderPage } from './resume-template.js';

const STYLE = `
.offer { margin-top: 28pt; }
.subject { font-weight: 600; margin-top: 16pt; }
main { margin-top: 16pt; }
main p { margin-top: 9pt; }
.signature { margin-top: 24pt; }
`;

/**
 * Fonction pure (ADR-004). L'en-tête, l'objet et la signature viennent du profil et de l'offre ; le
 * corps est celui que l'utilisateur a relu, sans ajout.
 */
export function renderLetterHtml(
  { contact }: MasterProfile,
  letter: CoverLetter,
  offer: { title: string; company: string | null },
  design: ResumeDesign,
): string {
  const paragraphs = letter.map(
    (paragraph) => `<p>${escape(paragraph.map(({ text }) => text).join(' '))}</p>`,
  );
  return renderPage(
    'Lettre de motivation',
    contact,
    design,
    `${offer.company === null ? '' : `<p class="offer">${escape(offer.company)}</p>`}
<p class="subject">Objet : candidature au poste « ${escape(offer.title)} »</p>
<main>${paragraphs.join('\n')}</main>
<p class="signature">${escape(contact.fullName)}</p>`,
    STYLE,
  );
}
