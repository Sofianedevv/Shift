import { RESUME_MAX_BYTES } from '@shift/shared';
import type { z } from 'zod';

type Issue = { code?: string | undefined; format?: unknown; maximum?: unknown };

/** Messages affichés sous un champ. Ceux qu'un schéma définit lui-même restent prioritaires. */
export function describeIssue({ code, format, maximum }: Issue): string {
  switch (code) {
    case 'too_small':
      return 'Champ obligatoire';
    case 'too_big':
      return `Maximum dépassé (${String(maximum)})`;
    case 'invalid_type':
      return 'Valeur attendue';
    case 'invalid_format':
      if (format === 'email') return 'Adresse e-mail invalide';
      if (format === 'url') return 'Adresse web attendue, avec https://';
      return 'Format invalide';
    default:
      return 'Valeur invalide';
  }
}

export type FieldErrors = ReadonlyMap<string, string>;

/** Premier message de chaque champ, par chemin : `experiences.0.title`. */
export function fieldErrors(error: z.ZodError | undefined): FieldErrors {
  const errors = new Map<string, string>();
  for (const { path, message } of error?.issues ?? []) {
    const key = path.join('.');
    if (!errors.has(key)) errors.set(key, message);
  }
  return errors;
}

/** Le PDF choisi dans le formulaire, ou le motif de son refus. */
export function resumeFile(form: FormData): File | string {
  const file = form.get('resume');
  if (!(file instanceof File) || file.type !== 'application/pdf') {
    return 'Choisissez un fichier PDF.';
  }
  return file.size > RESUME_MAX_BYTES ? 'Ce fichier dépasse 5 Mo.' : file;
}
