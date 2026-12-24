'use client';

import { type ComponentProps, createContext, type ReactNode, use, useState } from 'react';
import type { FieldErrors } from '../lib/validation';
import { TextArea, TextField } from './text-field';

/** Erreurs par chemin ; `showAll` les révèle toutes après une tentative d'enregistrement. */
export const ValidationContext = createContext<{ errors: FieldErrors; showAll: boolean }>({
  errors: new Map(),
  showAll: false,
});

type BoundProps = {
  path: string;
  label: string;
  hint?: string;
  className?: string;
};

function useError(path: string) {
  const { errors, showAll } = use(ValidationContext);
  const [touched, setTouched] = useState(false);
  return {
    error: touched || showAll ? errors.get(path) : undefined,
    onBlur: () => {
      setTouched(true);
    },
  };
}

export function BoundField({
  path,
  value,
  onChange,
  type,
  multiline = false,
  ...props
}: BoundProps & {
  value: string;
  onChange: (value: string) => void;
  type?: ComponentProps<'input'>['type'];
  multiline?: boolean;
}) {
  const validation = useError(path);
  const shared = { ...props, ...validation, value };
  return multiline ? (
    <TextArea
      {...shared}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  ) : (
    <TextField
      {...shared}
      type={type}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  );
}

/** Champ facultatif : vide, il vaut `null`. */
export function OptionalField({
  value,
  onChange,
  ...props
}: Omit<ComponentProps<typeof BoundField>, 'value' | 'onChange'> & {
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  return (
    <BoundField
      {...props}
      value={value ?? ''}
      onChange={(text) => {
        onChange(text === '' ? null : text);
      }}
    />
  );
}

export function NumberField({
  path,
  value,
  onChange,
  ...props
}: BoundProps & { value: number; onChange: (value: number) => void }) {
  const validation = useError(path);
  return (
    <TextField
      {...props}
      {...validation}
      type="number"
      step="any"
      value={Number.isNaN(value) ? '' : value}
      onChange={(event) => {
        onChange(event.target.valueAsNumber);
      }}
    />
  );
}

/** Liste saisie comme un texte ; le texte brut est gardé pour ne pas avaler un séparateur frappé. */
export function ListField({
  path,
  separator,
  items,
  onChange,
  ...props
}: BoundProps & { separator: ',' | '\n'; items: string[]; onChange: (items: string[]) => void }) {
  const [text, setText] = useState(() => items.join(separator === ',' ? ', ' : '\n'));
  const { errors, showAll } = use(ValidationContext);
  const [touched, setTouched] = useState(false);
  const wrong = items.findIndex((_, index) => errors.has(`${path}.${String(index)}`));
  const message =
    wrong === -1
      ? errors.get(path)
      : `« ${items[wrong] ?? ''} » : ${errors.get(`${path}.${String(wrong)}`) ?? ''}`;
  return (
    <TextArea
      {...props}
      rows={separator === ',' ? 2 : 4}
      value={text}
      error={touched || showAll ? message : undefined}
      onBlur={() => {
        setTouched(true);
      }}
      onChange={(event) => {
        setText(event.target.value);
        onChange(
          event.target.value
            .split(separator)
            .map((item) => item.trim())
            .filter((item) => item !== ''),
        );
      }}
    />
  );
}

export function Choices<T extends string>({
  legend,
  options,
  selected,
  onChange,
}: {
  legend: string;
  options: readonly (readonly [T, string])[];
  selected: T[];
  onChange: (selected: T[]) => void;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {options.map(([value, label]) => (
          <label key={value} className="flex items-center gap-2">
            <input
              type="checkbox"
              className="accent-accent size-4"
              checked={selected.includes(value)}
              onChange={(event) => {
                onChange(
                  event.target.checked
                    ? [...selected, value]
                    : selected.filter((other) => other !== value),
                );
              }}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Suite d'éléments que l'on ajoute, modifie et retire. */
export function Repeater<T extends object>({
  items,
  onChange,
  create,
  addLabel,
  itemLabel,
  children,
}: {
  items: T[];
  onChange: (items: T[]) => void;
  create: () => T;
  addLabel: string;
  itemLabel: string;
  children: (item: T, update: (change: Partial<T>) => void, index: number) => ReactNode;
}) {
  return (
    <div className="grid gap-4">
      {items.map((item, index) => (
        <div key={'id' in item ? String(item.id) : index} className="border-line border-b pb-4">
          {children(
            item,
            (change) => {
              onChange(items.map((other, at) => (at === index ? { ...other, ...change } : other)));
            },
            index,
          )}
          <button
            type="button"
            className="link text-soft mt-3 cursor-pointer text-sm"
            onClick={() => {
              onChange(items.filter((_, at) => at !== index));
            }}
          >
            Retirer {itemLabel} {index + 1}
          </button>
        </div>
      ))}
      <button
        type="button"
        className="button justify-self-start"
        onClick={() => {
          onChange([...items, create()]);
        }}
      >
        {addLabel}
      </button>
    </div>
  );
}
