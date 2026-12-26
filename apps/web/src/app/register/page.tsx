import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { StandaloneAuth } from '../../components/auth-dialog';
import { Landing } from '../../components/landing';
import { safeNext } from '../../lib/auth-redirect';
import { readUser } from '../../lib/session';

export const metadata: Metadata = { title: 'Inscription' };

/** Adresse ouverte directement : la même modale, devant la présentation. */
export default async function RegisterPage({ searchParams }: PageProps<'/register'>) {
  const next = safeNext((await searchParams).next);
  if (await readUser()) redirect(next);
  return (
    <>
      <Landing />
      <StandaloneAuth mode="register" next={next} />
    </>
  );
}
