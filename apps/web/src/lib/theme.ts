import { z } from 'zod';

/** `system` suit le réglage clair ou sombre de l'appareil. */
export const themeSchema = z.enum(['system', 'light', 'dark']);

export type Theme = z.infer<typeof themeSchema>;
