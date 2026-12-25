'use client';

import type { Place } from '@shift/shared';
import { useState } from 'react';
import { placeOptions } from '../lib/places';
import { SelectField } from './select-field';

/** Pays, région et ville : seul le plus précis des trois est envoyé, car il contient les autres. */
export function PlaceFields({
  places,
  selected,
}: {
  places: Place[];
  selected: string | undefined;
}) {
  const [place, setPlace] = useState(selected ?? '');
  const { country, region, city, countries, regions, cities } = placeOptions(places, place);
  return (
    <>
      <input type="hidden" name="place" value={place} />
      <SelectField
        label="Pays"
        options={countries}
        emptyLabel="Tous"
        value={country}
        onChange={(event) => {
          setPlace(event.target.value);
        }}
      />
      <SelectField
        label="Région"
        options={regions}
        emptyLabel="Toutes"
        value={region}
        onChange={(event) => {
          setPlace(event.target.value || country);
        }}
      />
      <SelectField
        label="Ville"
        options={cities}
        emptyLabel="Toutes"
        value={city}
        onChange={(event) => {
          setPlace(event.target.value || region);
        }}
      />
    </>
  );
}
