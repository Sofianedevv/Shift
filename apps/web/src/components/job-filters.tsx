import type { JobFilter } from '@shift/shared';
import Form from 'next/form';
import Link from 'next/link';
import { REMOTE_LABELS, STATUS_FILTER_LABELS } from '../lib/labels';
import { SelectField } from './select-field';
import { TextField } from './text-field';

export function JobFilters({
  filter,
  tags,
  filtered,
}: {
  filter: JobFilter;
  tags: string[];
  filtered: boolean;
}) {
  return (
    <Form
      // Un nouveau jeu de filtres recrée les champs avec leurs valeurs.
      key={JSON.stringify(filter)}
      action="/jobs"
      className="mt-8 grid grid-cols-2 items-end gap-3 lg:grid-cols-[1fr_140px_1fr_1fr_auto]"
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
        label="Lieu de travail"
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
      <div className="col-span-2 flex items-center gap-4 lg:col-span-1">
        <button type="submit" className="button">
          Filtrer
        </button>
        {filtered && (
          <Link href="/jobs" className="link text-sm">
            Effacer
          </Link>
        )}
      </div>
    </Form>
  );
}
