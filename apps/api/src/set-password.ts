import 'reflect-metadata';
import { createInterface } from 'node:readline/promises';
import { hash } from '@node-rs/argon2';
import { registerSchema } from '@shift/shared';
import { parseEnv } from './config/env.js';
import { PrismaService } from './database/prisma.service.js';

/**
 * Donne un mot de passe à un compte, et ferme ses sessions. Réservé à qui a accès au serveur : ouvre
 * un compte antérieur à l'authentification, ou remplace un mot de passe oublié.
 */
const email = registerSchema.shape.email.parse(process.argv[2]);
const terminal = createInterface({ input: process.stdin, output: process.stdout });
const password = registerSchema.shape.password.parse(
  await terminal.question('Nouveau mot de passe : '),
);
terminal.close();
const prisma = new PrismaService(parseEnv(process.env));
try {
  await prisma.user.update({
    where: { email },
    data: { passwordHash: await hash(password), refreshTokens: { deleteMany: {} } },
  });
  process.stdout.write('Mot de passe enregistré.\n');
} finally {
  await prisma.$disconnect();
}
