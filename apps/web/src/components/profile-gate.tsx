'use client';

import { createProfileSchema, type MasterProfileView } from '@shift/shared';
import { type SubmitEvent, useState, useTransition } from 'react';
import { openProfile } from '../lib/actions';
import { emptyProfile } from '../lib/profile-draft';
import { describeIssue } from '../lib/validation';
import { ProfileEditor } from './profile-editor';
import { TextField } from './ui/fields';

/**
 * Retrouve un profil existant par son adresse, ou ouvre un profil vide. L'éditeur reste monté quand
 * l'enregistrement crée le compte : le bilan d'un import demeure affiché.
 */
export function ProfileGate({
  view,
  cities,
}: {
  view: MasterProfileView | null;
  cities: string[];
}) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [missing, setMissing] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = createProfileSchema.shape.email.safeParse(email, { error: describeIssue });
    setError(result.error?.issues[0]?.message);
    if (!result.success) return;
    startTransition(async () => {
      const outcome = await openProfile(result.data);
      if (outcome === 'missing') {
        setEmail(result.data);
        setMissing(true);
      } else setError(outcome?.error);
    });
  }

  if (view) return <ProfileEditor initial={view.profile} resume={view.resume} cities={cities} />;
  if (missing)
    return <ProfileEditor initial={emptyProfile(email)} resume={null} accountEmail={email} />;
  return (
    <form noValidate onSubmit={submit} className="mx-auto grid max-w-md gap-4 px-6 py-20">
      <div>
        <h2>Tout part de votre profil</h2>
        <p className="text-soft mt-1">
          Il classe les offres et sert de seule source aux CV adaptés : rien n’y est inventé.
        </p>
      </div>
      <TextField
        label="Votre adresse e-mail"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
        }}
        hint="Rouvre votre profil, ou en commence un nouveau"
        error={error}
      />
      <button type="submit" disabled={pending} className="button button-primary justify-self-start">
        {pending ? 'Recherche…' : 'Continuer'}
      </button>
    </form>
  );
}
