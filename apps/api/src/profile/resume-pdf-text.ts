import { UnprocessableEntityException } from '@nestjs/common';
import { getDocument, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';

const MAX_PAGES = 10;
const MAX_CHARS = 40_000;
/** En dessous, le PDF est sans doute une image numérisée. */
const MIN_CHARS = 100;

/** Texte d'un CV, suivi des adresses de ses liens cliquables, souvent masquées par un libellé. */
export async function readResumePdf(file: Uint8Array): Promise<string> {
  const loading = getDocument({
    // pdf.js s'approprie la mémoire reçue et refuse un Buffer de Node.
    data: new Uint8Array(file),
    verbosity: VerbosityLevel.ERRORS,
  });
  try {
    const pdf = await loading.promise.catch((cause: unknown) => {
      throw new UnprocessableEntityException('PDF illisible ou protégé par un mot de passe.', {
        cause,
      });
    });
    if (pdf.numPages > MAX_PAGES) {
      throw new UnprocessableEntityException(`CV trop long : ${String(MAX_PAGES)} pages au plus.`);
    }
    let text = '';
    const links = new Set<string>();
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const { items } = await page.getTextContent();
      for (const item of items) if ('str' in item) text += item.str + (item.hasEOL ? '\n' : '');
      text += '\n';
      for (const { url } of (await page.getAnnotations()) as { url?: unknown }[]) {
        if (typeof url === 'string') links.add(url.replace(/^mailto:/, ''));
      }
    }
    // PostgreSQL refuse le caractère nul, que certaines polices produisent.
    text = text.replaceAll('\0', '').trim();
    if (text.length < MIN_CHARS) {
      throw new UnprocessableEntityException(
        'Ce PDF ne contient pas de texte lisible : c’est sans doute un scan. Exportez votre CV en PDF depuis un traitement de texte.',
      );
    }
    if (text.length > MAX_CHARS) throw new UnprocessableEntityException('CV trop long.');
    return [text, ...links].join('\n');
  } finally {
    await loading.destroy();
  }
}
