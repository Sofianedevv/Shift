import { expect, it } from 'vitest';
import { registerSchema } from './auth.js';

const valid = { fullName: 'Camille', email: 'Camille@Exemple.fr', password: 'orage-violet-42' };

it('accepte une inscription et met l’adresse en minuscules', () => {
  expect(registerSchema.parse(valid).email).toBe('camille@exemple.fr');
});

it.each(['court-1', 'sans-aucun-chiffre', '123456789012', `a1${'x'.repeat(127)}`])(
  'refuse le mot de passe « %s »',
  (password) => {
    expect(registerSchema.safeParse({ ...valid, password }).success).toBe(false);
  },
);

it('refuse un champ inconnu', () => {
  expect(registerSchema.safeParse({ ...valid, role: 'admin' }).success).toBe(false);
});
