'use client';

import type { MasterProfile } from '@shift/shared';
import { useId, useState } from 'react';
import { CONTRACT_LABELS, REMOTE_LABELS } from '../lib/labels';
import { Choices } from './profile-fields';

export type SearchCriteria = MasterProfile['searchCriteria'];

/** Contrats, mode de travail et villes ; `cities` propose celles des offres connues. */
export function SearchFields({
  criteria,
  onChange,
  cities,
}: {
  criteria: SearchCriteria;
  onChange: (change: Partial<SearchCriteria>) => void;
  cities: string[];
}) {
  return (
    <div className="grid gap-5">
      <Choices
        legend="Contrats recherchés"
        options={[
          ['CDI', CONTRACT_LABELS.CDI],
          ['CDD', CONTRACT_LABELS.CDD],
          ['INTERNSHIP', CONTRACT_LABELS.INTERNSHIP],
          ['APPRENTICESHIP', CONTRACT_LABELS.APPRENTICESHIP],
          ['FREELANCE', CONTRACT_LABELS.FREELANCE],
        ]}
        selected={criteria.contractTypes}
        onChange={(contractTypes) => {
          onChange({ contractTypes });
        }}
      />
      <CityField
        cities={criteria.locations}
        suggestions={cities}
        onChange={(locations) => {
          onChange({ locations });
        }}
      />
      <Choices
        legend="Mode de travail"
        options={[
          ['ONSITE', REMOTE_LABELS.ONSITE],
          ['HYBRID', REMOTE_LABELS.HYBRID],
          ['REMOTE', REMOTE_LABELS.REMOTE],
        ]}
        selected={criteria.remoteModes}
        onChange={(remoteModes) => {
          onChange({ remoteModes });
        }}
      />
    </div>
  );
}

function CityField({
  cities,
  suggestions,
  onChange,
}: {
  cities: string[];
  suggestions: string[];
  onChange: (cities: string[]) => void;
}) {
  const id = useId();
  const [chosen, setChosen] = useState(cities);
  const [text, setText] = useState('');

  /** La ville en cours de saisie compte déjà : elle n'est pas perdue si l'on enregistre aussitôt. */
  const update = (list: string[], draft: string) => {
    const typed = draft.split(',').flatMap((city) => city.trim() || []);
    const all = [...new Set([...list, ...typed])];
    onChange(all);
    return all;
  };
  const add = () => {
    setChosen(update(chosen, text));
    setText('');
  };

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        Villes où travailler
      </label>
      {chosen.length > 0 && (
        <ul aria-label="Villes choisies" className="flex flex-wrap gap-2">
          {chosen.map((city) => (
            <li
              key={city}
              className="bg-accent-wash text-accent flex h-8 items-center rounded-lg pl-3 text-sm"
            >
              {city}
              <button
                type="button"
                aria-label={`Retirer ${city}`}
                className="size-8 cursor-pointer"
                onClick={() => {
                  const rest = chosen.filter((other) => other !== city);
                  setChosen(rest);
                  update(rest, text);
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex max-w-md gap-2">
        <input
          id={id}
          list={`${id}-suggestions`}
          aria-describedby={`${id}-hint`}
          maxLength={300}
          className="control h-9"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            update(chosen, event.target.value);
          }}
          onKeyDown={(event) => {
            // Entrée ajoute la ville au lieu d'enregistrer le formulaire.
            if (event.key !== 'Enter' || text.trim() === '') return;
            event.preventDefault();
            add();
          }}
        />
        <datalist id={`${id}-suggestions`}>
          {suggestions.map((city) => (
            <option key={city} value={city} />
          ))}
        </datalist>
        <button type="button" className="button" onClick={add}>
          Ajouter
        </button>
      </div>
      <p id={`${id}-hint`} className="text-muted text-[13px]">
        Une région ou un pays convient aussi
      </p>
    </div>
  );
}
