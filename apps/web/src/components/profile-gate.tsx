'use client';

import { createProfileSchema, type MasterProfileView } from '@shift/shared';
import { type SubmitEvent, useState, useTransition } from 'react';
import { openProfile } from '../lib/actions';
import { describeIssue } from '../lib/validation';
import { ProfileEditor } from './profile-editor';
import { emptyProfile } from '../lib/profile-draft';
import { TextField } from './text-field';

/**
 * Retrouve un profil existant par son adresse, ou ouvre un CV maître vide. L'éditeur reste monté quand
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

  if (view)
    return (
      <ProfileEditor
        initial={view.profile}
        version={view.version}
        resume={view.resume}
        cities={cities}
      />
    );
  if (missing)
    return <ProfileEditor initial={emptyProfile(email)} resume={null} accountEmail={email} />;
  return (
    <form noValidate onSubmit={submit} className="panel mt-8 grid max-w-xl gap-4 p-6">
      <TextField
        label="Votre adresse e-mail"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
        }}
        hint="Rouvre votre CV maître, ou en commence un nouveau"
        error={error}
      />
      <button type="submit" disabled={pending} className="button button-primary justify-self-start">
        {pending ? 'Recherche…' : 'Continuer'}
      </button>
    </form>
  );
}
