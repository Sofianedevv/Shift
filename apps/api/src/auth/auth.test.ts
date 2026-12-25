import { type INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '@shift/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApplicationsController } from '../applications/applications.controller.js';
import { ENV } from '../config/config.module.js';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { JobFeedService } from '../jobs/job-feed.service.js';
import { JobsController } from '../jobs/jobs.controller.js';
import { ProfileController } from '../profile/profile.controller.js';
import { ProfileService } from '../profile/profile.service.js';
import { AccessTokens } from './access-tokens.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

type UserRow = { id: string; email: string; fullName: string; passwordHash: string | null };
type TokenRow = {
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  rotatedAt: Date | null;
};

/** Tables `User` et `RefreshToken` en mémoire, limitées aux requêtes d'`AuthService`. */
function memoryDatabase() {
  const users: UserRow[] = [];
  let tokens: TokenRow[] = [];
  const database = {
    user: {
      create: ({ data }: { data: Omit<UserRow, 'id'> }) => {
        if (users.some(({ email }) => email === data.email)) {
          const details = { code: 'P2002', clientVersion: 'test' };
          return Promise.reject(new Prisma.PrismaClientKnownRequestError('doublon', details));
        }
        const user = { id: crypto.randomUUID(), ...data };
        users.push(user);
        return Promise.resolve({ id: user.id, email: user.email, fullName: user.fullName });
      },
      findUnique: ({ where, select }: { where: Partial<UserRow>; select: object }) => {
        const user = users.find(({ id, email }) => id === where.id || email === where.email);
        return Promise.resolve(
          user && Object.fromEntries(Object.entries(user).filter(([key]) => key in select)),
        );
      },
    },
    refreshToken: {
      create: ({ data }: { data: Omit<TokenRow, 'rotatedAt'> }) => {
        tokens.push({ ...data, rotatedAt: null });
        return Promise.resolve();
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { tokenHash: string };
        data: { rotatedAt: Date };
      }) => {
        const row = tokens.find((token) => token.tokenHash === where.tokenHash && !token.rotatedAt);
        if (row) row.rotatedAt = data.rotatedAt;
        return Promise.resolve({ count: row ? 1 : 0 });
      },
      findUnique: ({ where }: { where: { tokenHash: string } }) =>
        Promise.resolve(tokens.find(({ tokenHash }) => tokenHash === where.tokenHash) ?? null),
      deleteMany: ({ where }: { where: { familyId?: string } }) => {
        tokens = tokens.filter(({ familyId }) => familyId !== where.familyId);
        return Promise.resolve();
      },
    },
    $transaction: <T>(work: (client: unknown) => Promise<T>): Promise<T> => work(database),
  };
  return { database, users, readTokens: () => tokens };
}

const account = {
  fullName: 'Camille Test',
  email: 'camille@exemple.fr',
  password: 'orage-violet-42',
};
const SECRET = 'un-secret-de-test-assez-long-pour-hs256';

let app: INestApplication;
let url: string;
let memory: ReturnType<typeof memoryDatabase>;
const feed = { list: vi.fn(), detail: vi.fn() };
const profiles = { get: vi.fn() };

beforeEach(async () => {
  memory = memoryDatabase();
  for (const spy of [feed.list, feed.detail, profiles.get]) spy.mockReset().mockResolvedValue({});
  const moduleRef = await Test.createTestingModule({
    controllers: [AuthController, JobsController, ProfileController, ApplicationsController],
    providers: [
      AuthService,
      AccessTokens,
      { provide: JwtService, useValue: new JwtService({ secret: SECRET }) },
      { provide: PrismaService, useValue: memory.database },
      { provide: ENV, useValue: { WEB_ORIGIN: 'https://shift.exemple.fr' } },
      { provide: JobFeedService, useValue: feed },
      { provide: ProfileService, useValue: profiles },
      { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
    ],
  })
    // Une route protégée ne doit pas atteindre son service : celui-ci n'a aucune méthode.
    .useMocker(() => ({}))
    .compile();
  app = moduleRef.createNestApplication();
  app.useLogger(false);
  await app.listen(0, '127.0.0.1');
  url = await app.getUrl();
});

afterEach(async () => {
  vi.useRealTimers();
  await app.close();
});

function call(method: string, path: string, { body, cookie }: { body?: object; cookie?: string }) {
  return fetch(`${url}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(cookie !== undefined && { cookie }) },
    ...(body && { body: JSON.stringify(body) }),
  });
}

/** Cookies posés par une réponse, comme le navigateur les renverrait. */
const cookiesOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');

const register = () => call('POST', '/auth/register', { body: account });

describe('inscription et connexion', () => {
  it('crée le compte sans exposer le hash, et ouvre la session', async () => {
    const response = await register();
    expect(response.status).toBe(201);
    const { id, ...user } = (await response.json()) as { id: string };
    expect(user).toEqual({ email: account.email, fullName: account.fullName });
    expect(memory.users[0]?.passwordHash).toMatch(/^\$argon2id\$/);
    for (const cookie of response.headers.getSetCookie()) {
      expect(cookie).toMatch(/HttpOnly; SameSite=Lax; Secure$/);
    }
    const me = await call('GET', '/auth/me', { cookie: cookiesOf(response) });
    expect(await me.json()).toEqual({ id, ...user });
  });

  it('refuse une adresse déjà utilisée (409)', async () => {
    await register();
    const response = await register();
    expect(response.status).toBe(409);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it('refuse un mot de passe faible (400)', async () => {
    const body = { ...account, password: 'court1' };
    expect((await call('POST', '/auth/register', { body })).status).toBe(400);
  });

  it('connecte avec le bon mot de passe, et rend la même erreur sinon (401)', async () => {
    await register();
    const login = (email: string, password: string) =>
      call('POST', '/auth/login', { body: { email, password } });
    const accepted = await login('Camille@Exemple.fr', account.password);
    expect(accepted.status).toBe(200);
    expect(cookiesOf(accepted)).toContain(REFRESH_COOKIE);

    const wrong = await login(account.email, 'mauvais');
    const unknown = await login('inconnu@exemple.fr', account.password);
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(await wrong.json()).toEqual(await unknown.json());
    expect(wrong.headers.getSetCookie()).toEqual([]);
  });

  it('refuse un compte antérieur à l’authentification, sans mot de passe', async () => {
    memory.users.push({ ...account, id: crypto.randomUUID(), passwordHash: null });
    const { email, password } = account;
    const response = await call('POST', '/auth/login', { body: { email, password } });
    expect(response.status).toBe(401);
  });
});

describe('session', () => {
  const refresh = (cookie: string) => call('POST', '/auth/refresh', { cookie });

  it('échange le jeton, tolère des appels parallèles, puis ferme tout sur un jeton rejoué', async () => {
    const first = cookiesOf(await register());
    const [one, two] = await Promise.all([refresh(first), refresh(first)]);
    expect([one.status, two.status]).toEqual([204, 204]);
    expect(new Set([first, cookiesOf(one), cookiesOf(two)]).size).toBe(3);

    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 31_000 });
    const replayed = await refresh(first);
    expect(replayed.status).toBe(401);
    expect(replayed.headers.getSetCookie()[0]).toContain('Expires=Thu, 01 Jan 1970');
    // Le voleur comme l'utilisateur doivent se reconnecter.
    expect((await refresh(cookiesOf(one))).status).toBe(401);
    expect(memory.readTokens()).toEqual([]);
  });

  it('refuse un jeton expiré', async () => {
    const cookie = cookiesOf(await register());
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 31 * 24 * 3_600_000 });
    expect((await refresh(cookie)).status).toBe(401);
  });

  it('révoque la session et efface les cookies à la déconnexion', async () => {
    const cookie = cookiesOf(await register());
    const response = await call('POST', '/auth/logout', { cookie });
    expect(response.status).toBe(204);
    expect(cookiesOf(response)).toBe(`${ACCESS_COOKIE}=; ${REFRESH_COOKIE}=`);
    expect((await refresh(cookie)).status).toBe(401);
  });
});

const ID = '01890000-0000-7000-8000-000000000000';

describe('accès', () => {
  it.each([
    ['GET', '/auth/me'],
    ['GET', '/profile'],
    ['PUT', '/profile'],
    ['DELETE', '/profile'],
    ['GET', '/profile/resume'],
    ['PUT', '/profile/resume?fileName=cv.pdf'],
    ['POST', '/profile/resume-imports'],
    ['GET', `/profile/resume-imports/${ID}`],
    ['GET', '/applications'],
    ['GET', '/applications/sent'],
    ['POST', '/applications'],
    ['GET', `/applications/${ID}`],
    ['PATCH', `/applications/${ID}`],
    ['GET', `/applications/${ID}/pdf`],
    ['GET', `/applications/${ID}/letter`],
    ['GET', '/jobs/overview'],
    ['PUT', `/jobs/${ID}/triage`],
    ['POST', '/jobs/sync'],
    ['POST', '/jobs/import'],
    ['POST', '/jobs/ingestions'],
    ['GET', `/jobs/ingestions/${ID}`],
  ])('refuse un visiteur : %s %s', async (method, path) => {
    expect((await call(method, path, {})).status).toBe(401);
  });

  it('refuse un jeton signé avec un autre secret', async () => {
    const forged = new JwtService({ secret: 'x'.repeat(32) }).sign({ sub: ID });
    const cookie = `${ACCESS_COOKIE}=${forged}`;
    expect((await call('GET', '/profile', { cookie })).status).toBe(401);
    // Une route publique le traite en visiteur.
    expect((await call('GET', '/jobs', { cookie })).status).toBe(200);
    expect(feed.list).toHaveBeenLastCalledWith(null, expect.anything());
  });

  it('ouvre les offres aux visiteurs, et reconnaît l’utilisateur connecté', async () => {
    expect((await call('GET', '/jobs', {})).status).toBe(200);
    expect(feed.list).toHaveBeenLastCalledWith(null, expect.anything());
    expect((await call('GET', `/jobs/${ID}`, {})).status).toBe(200);
    expect(feed.detail).toHaveBeenLastCalledWith(null, ID);

    const cookie = cookiesOf(await register());
    const userId = memory.users[0]?.id;
    await call('GET', '/jobs', { cookie });
    expect(feed.list).toHaveBeenLastCalledWith(userId, expect.anything());
    await call('GET', '/profile', { cookie });
    expect(profiles.get).toHaveBeenLastCalledWith(userId);
  });
});
