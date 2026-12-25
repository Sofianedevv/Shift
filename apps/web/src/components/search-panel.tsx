'use client';

import type { MasterProfile } from '@shift/shared';
import { useState, useTransition } from 'react';
import { saveProfile } from '../lib/actions';
import { searchGaps } from '../lib/profile-draft';
import { type SearchCriteria, SearchFields } from './search-fields';

/** Recherche de l'utilisateur, modifiable sans ouvrir tout le CV maître. */
export function SearchPanel({
  profile,
  cities,
  onSaved,
}: {
  profile: MasterProfile;
  cities: string[];
  onSaved: (profile: MasterProfile) => void;
}) {
  const [change, setChange] = useState<Partial<SearchCriteria>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const criteria = { ...profile.searchCriteria, ...change };
  const dirty = Object.keys(change).length > 0;
  const gaps = searchGaps(profile.searchCriteria);

  return (
    <form
      aria-labelledby="search"
      className="panel p-6"
      onSubmit={(event) => {
        event.preventDefault();
        const missing = searchGaps(criteria);
        setErrors(missing);
        if (missing.length > 0) return;
        const next = { ...profile, searchCriteria: criteria };
        startTransition(async () => {
          const failure = await saveProfile(next);
          if (failure) {
            setErrors([failure.error]);
            return;
          }
          setChange({});
          onSaved(next);
        });
      }}
    >
      <h2 id="search">Votre recherche</h2>
      <p className="text-soft mt-1 mb-5 text-sm">
        {gaps.length > 0
          ? 'À compléter pour que les offres proposées vous correspondent'
          : 'Les offres d’un autre contrat ou d’une autre ville sont écartées'}
      </p>
      <SearchFields
        criteria={criteria}
        cities={cities}
        onChange={(update) => {
          setChange({ ...change, ...update });
          setErrors([]);
        }}
      />
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending || !dirty} className="button button-primary">
          {pending ? 'Enregistrement…' : 'Enregistrer ma recherche'}
        </button>
        {errors.length > 0 && (
          <p role="alert" className="text-danger text-sm">
            {errors.join(' ')}
          </p>
        )}
      </div>
    </form>
  );
}
