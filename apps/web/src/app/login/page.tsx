import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthForm } from '../../components/auth-form';
import { TopBar } from '../../components/top-bar';
import { safeNext } from '../../lib/auth-redirect';
import { readUser } from '../../lib/session';

export const metadata: Metadata = { title: 'Connexion' };

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const next = safeNext((await searchParams).next);
  if (await readUser()) redirect(next);
  return (
    <>
      <TopBar title="Connexion" />
      <AuthForm mode="login" next={next} />
    </>
  );
}
