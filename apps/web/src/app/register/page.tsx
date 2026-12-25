import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthForm } from '../../components/auth-form';
import { TopBar } from '../../components/top-bar';
import { safeNext } from '../../lib/auth-redirect';
import { readUser } from '../../lib/session';

export const metadata: Metadata = { title: 'Inscription' };

export default async function RegisterPage({ searchParams }: PageProps<'/register'>) {
  const next = safeNext((await searchParams).next);
  if (await readUser()) redirect(next);
  return (
    <>
      <TopBar title="Inscription" />
      <AuthForm mode="register" next={next} />
    </>
  );
}
