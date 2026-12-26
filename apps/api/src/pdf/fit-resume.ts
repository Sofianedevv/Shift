import type { MasterProfile, ResumeDesign, TailoredResume } from '@shift/shared';
import { RunError } from '../queues/run-error.js';
import type { PdfRenderer } from './pdf-renderer.js';
import { renderResumeHtml } from './resume-template.js';

/** `null` : mise en page aérée. Ensuite, espacements resserrés et texte réduit, 6,5 pt au moins. */
const ZOOMS = [null, ...Array.from({ length: 15 }, (_, step) => (1000 - 25 * step) / 1000)];

/** Imprime tout le CV sur une page, dans les plus grands caractères possibles (ADR-004). */
export async function printOnePage(
  renderer: PdfRenderer,
  profile: MasterProfile,
  resume: TailoredResume,
  design: ResumeDesign,
): Promise<{ html: string; pdf: Buffer }> {
  for (const zoom of ZOOMS) {
    const html = renderResumeHtml(profile, resume, design, zoom);
    const { pdf, pageCount } = await renderer.print(html);
    if (pageCount === 1) return { html, pdf };
  }
  throw new RunError(
    'Le CV complet ne tient pas sur une page, même en petits caractères. Raccourcissez les textes de votre profil.',
  );
}
