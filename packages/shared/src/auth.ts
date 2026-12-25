import { z } from 'zod';

const email = z.email().max(254).toLowerCase();

export const registerSchema = z.strictObject({
  fullName: z.string().trim().min(1).max(300),
  email,
  /** Borne haute : hacher un texte sans limite occuperait le serveur. */
  password: z
    .string()
    .min(12, '12 caractères au moins')
    .max(128, '128 caractères au plus')
    .regex(/\p{L}/u, 'Ajoutez au moins une lettre')
    .regex(/\d/, 'Ajoutez au moins un chiffre'),
});

export type Register = z.infer<typeof registerSchema>;

/** Sans les règles d'inscription : un refus ne dit rien du mot de passe attendu. */
export const loginSchema = z.strictObject({ email, password: z.string().min(1).max(128) });

export type Login = z.infer<typeof loginSchema>;

export const userSchema = z.strictObject({ id: z.uuid(), email: z.string(), fullName: z.string() });

export type User = z.infer<typeof userSchema>;

/** Cookies posés par l'API, relayés et relus par le web. */
export const ACCESS_COOKIE = 'shift_access';
export const REFRESH_COOKIE = 'shift_refresh';
