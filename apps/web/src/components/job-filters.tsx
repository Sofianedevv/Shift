'use client';

import { CONTRACT_LABELS, type JobFilter, type Place, REMOTE_LABELS } from '@shift/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { jobsHref, parseFilters } from '../lib/filters';
import { PlaceFields } from './place-fields';
import { SelectField, TextField } from './ui/fields';
import { Icon } from './ui/icon';
import { Sheet } from './ui/sheet';

/** Tous les critères ; l'appelant recrée ce composant à chaque nouveau jeu de filtres. */
export function JobFilters({
  filter,
  tags,
  places,
  scored,
}: {
  filter: JobFilter;
  tags: string[];
  places: Place[];
  /** Les offres ont un score. */
  scored: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="pill"
        onClick={() => {
          setOpen(true);
        }}
      >
        <Icon name="filter" className="-ml-1" />
        Filtres
      </button>
      <Sheet
        open={open}
        side="right"
        label="Filtres"
        onClose={() => {
          setOpen(false);
        }}
      >
        <form
          className="grid gap-5 p-5"
          onSubmit={(event) => {
            event.preventDefault();
            const chosen = Object.fromEntries(new FormData(event.currentTarget));
            setOpen(false);
            router.push(jobsHref(parseFilters({ ...filter, ...chosen, page: 1 })));
          }}
        >
          {scored && (
            <TextField
              label="Score minimum"
              name="minScore"
              type="number"
              min={0}
              max={100}
              defaultValue={filter.minScore}
            />
          )}
          <SelectField
            label="Mode de travail"
            name="remote"
            options={REMOTE_LABELS}
            emptyLabel="Tous"
            defaultValue={filter.remote}
          />
          <SelectField
            label="Contrat"
            name="contract"
            options={CONTRACT_LABELS}
            emptyLabel="Tous"
            defaultValue={filter.contract}
          />
          <TextField
            label="Technologie"
            name="stack"
            list="technologies"
            maxLength={80}
            defaultValue={filter.stack}
          />
          <datalist id="technologies">
            {tags.map((tag) => (
              <option key={tag} value={tag} />
            ))}
          </datalist>
          <PlaceFields places={places} selected={filter.place} />
          <button type="submit" className="button button-primary mt-1">
            Appliquer
          </button>
        </form>
      </Sheet>
    </>
  );
}
