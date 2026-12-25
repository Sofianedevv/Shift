import { type JobFilter, type Place, REMOTE_LABELS } from '@shift/shared';
import Form from 'next/form';
import Link from 'next/link';
import { STATUS_FILTER_LABELS } from '../lib/labels';
import { PlaceFields } from './place-fields';
import { SelectField } from './select-field';
import { TextField } from './text-field';

export function JobFilters({
  filter,
  tags,
  places,
  filtered,
}: {
  filter: JobFilter;
  tags: string[];
  places: Place[];
  filtered: boolean;
}) {
  return (
    <Form
      // Un nouveau jeu de filtres recrée les champs avec leurs valeurs.
      key={JSON.stringify(filter)}
      action="/jobs/list"
      className="mt-8 grid grid-cols-2 items-end gap-3 lg:grid-cols-4"
    >
      <SelectField
        label="Statut"
        name="status"
        options={STATUS_FILTER_LABELS}
        emptyLabel="Toutes les offres retenues"
        defaultValue={filter.status}
      />
      <TextField
        label="Score minimum"
        name="minScore"
        type="number"
        min={0}
        max={100}
        defaultValue={filter.minScore}
      />
      <SelectField
        label="Mode de travail"
        name="remote"
        options={REMOTE_LABELS}
        emptyLabel="Tous"
        defaultValue={filter.remote}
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
      <div className="col-span-2 flex items-center gap-4 lg:col-span-1">
        <button type="submit" className="button">
          Filtrer
        </button>
        {filtered && (
          <Link href="/jobs/list" className="link text-sm">
            Effacer
          </Link>
        )}
      </div>
    </Form>
  );
}
