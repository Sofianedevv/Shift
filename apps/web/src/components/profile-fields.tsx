'use client';

import {
  type ComponentProps,
  createContext,
  type ReactNode,
  use,
  useId,
  useRef,
  useState,
} from 'react';
import type { FieldErrors } from '../lib/validation';
import { TextArea, TextField } from './ui/fields';
import { Icon } from './ui/icon';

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

/** Première erreur de la liste, précédée de l'élément en cause. */
function listError(errors: FieldErrors, path: string, items: string[]): string | undefined {
  for (const [key, message] of errors) {
    if (key === path) return message;
    if (!key.startsWith(`${path}.`)) continue;
    const [index = ''] = key.slice(path.length + 1).split('.');
    return `« ${items[Number(index)] ?? ''} » : ${message}`;
  }
  return undefined;
}

/**
 * Liste d'étiquettes : Entrée ou un séparateur en ajoute une. Le texte en cours de frappe compte déjà,
 * pour ne pas être perdu si l'on enregistre aussitôt.
 */
export function TagField({
  path,
  label,
  hint = 'Entrée ou virgule pour ajouter',
  className = '',
  separator = /[,\n]/,
  suggestions = [],
  items,
  onChange,
}: BoundProps & {
  separator?: RegExp;
  suggestions?: string[];
  items: string[];
  onChange: (items: string[]) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [tags, setTags] = useState(items);
  const [text, setText] = useState('');
  const { errors, showAll } = use(ValidationContext);
  const [touched, setTouched] = useState(false);
  const error = touched || showAll ? listError(errors, path, items) : undefined;

  const update = (kept: string[], draft: string) => {
    const typed = draft.split(separator).flatMap((part) => part.trim() || []);
    const all = [...new Set([...kept, ...typed])];
    onChange(all);
    return all;
  };
  const add = (draft: string) => {
    setTags(update(tags, draft));
    setText('');
  };

  return (
    <div className={`grid content-start gap-1 ${className}`}>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <div
        className="control has-[input:focus-visible]:outline-accent flex flex-wrap gap-1.5 p-[5px] has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2"
        aria-invalid={error !== undefined}
      >
        {tags.map((tag) => (
          <span
            key={tag}
            className="bg-raised flex min-w-0 items-center rounded-md pl-2 text-[13px] wrap-anywhere"
          >
            {tag}
            <button
              type="button"
              aria-label={`Retirer ${tag}`}
              className="text-soft hover:text-ink grid size-6 shrink-0 cursor-pointer place-items-center transition-colors"
              onClick={(event) => {
                const rest = tags.filter((other) => other !== tag);
                setTags(rest);
                update(rest, text);
                // Au clavier, le focus se perdrait avec le bouton.
                if (event.detail === 0) input.current?.focus();
              }}
            >
              <Icon name="close" className="size-3" />
            </button>
          </span>
        ))}
        <input
          ref={input}
          id={id}
          list={suggestions.length > 0 ? `${id}-suggestions` : undefined}
          aria-describedby={`${id}-note`}
          aria-invalid={error !== undefined}
          maxLength={300}
          className="h-6 min-w-24 flex-1 bg-transparent px-1.5 outline-none"
          value={text}
          onBlur={() => {
            setTouched(true);
          }}
          onChange={(event) => {
            const { value } = event.target;
            if (separator.test(value)) add(value);
            else {
              setText(value);
              update(tags, value);
            }
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            // Sinon Entrée enregistrerait tout le formulaire.
            event.preventDefault();
            add(text);
          }}
          onPaste={(event) => {
            const pasted = event.clipboardData.getData('text');
            // Un champ d'une ligne collerait ces lignes entre elles.
            if (!pasted.includes('\n')) return;
            event.preventDefault();
            add(`${text}\n${pasted}`);
          }}
        />
        {suggestions.length > 0 && (
          <datalist id={`${id}-suggestions`}>
            {suggestions.map((suggestion) => (
              <option key={suggestion} value={suggestion} />
            ))}
          </datalist>
        )}
      </div>
      <p
        id={`${id}-note`}
        className={`text-[13px] ${error === undefined ? 'text-muted' : 'text-danger'}`}
      >
        {error ?? hint}
      </p>
    </div>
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
      <legend className="font-medium">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map(([value, label]) => (
          <label key={value} className="pill relative">
            <input
              type="checkbox"
              className="absolute inset-0 cursor-pointer opacity-0"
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
  path,
  items,
  onChange,
  create,
  addLabel,
  itemLabel,
  summary,
  children,
}: {
  path: string;
  items: T[];
  onChange: (items: T[]) => void;
  create: () => T;
  addLabel: string;
  itemLabel: string;
  /** Replie chaque élément derrière ce résumé. */
  summary?: (item: T) => { title: string; meta: string };
  children: (item: T, update: (change: Partial<T>) => void, path: string) => ReactNode;
}) {
  const keyOf = (item: T, index: number) => ('id' in item ? String(item.id) : index);
  const [initialKeys] = useState(() => new Set(items.map(keyOf)));
  return (
    <div className="grid gap-4">
      {items.map((item, index) => {
        const key = keyOf(item, index);
        const itemPath = `${path}.${String(index)}`;
        const removal = {
          label: `Retirer ${itemLabel} ${String(index + 1)}`,
          run: () => {
            onChange(items.filter((_, at) => at !== index));
          },
        };
        const content = children(
          item,
          (change) => {
            onChange(items.map((other, at) => (at === index ? { ...other, ...change } : other)));
          },
          itemPath,
        );
        return summary ? (
          <FoldedItem
            key={key}
            path={itemPath}
            isNew={!initialKeys.has(key)}
            removal={removal}
            {...summary(item)}
          >
            {content}
          </FoldedItem>
        ) : (
          <div key={key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            {content}
            <button
              type="button"
              aria-label={removal.label}
              title={removal.label}
              className="button button-quiet mt-6 w-9 px-0"
              onClick={removal.run}
            >
              <Icon name="close" />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className="button justify-self-start"
        onClick={() => {
          onChange([...items, create()]);
        }}
      >
        <Icon name="plus" />
        {addLabel}
      </button>
    </div>
  );
}

function FoldedItem({
  path,
  title,
  meta,
  isNew,
  removal,
  children,
}: {
  path: string;
  title: string;
  meta: string;
  isNew: boolean;
  removal: { label: string; run: () => void };
  children: ReactNode;
}) {
  const { errors, showAll } = use(ValidationContext);
  const invalid = showAll && [...errors.keys()].some((key) => key.startsWith(`${path}.`));
  // Figé : replier un élément pendant qu'on le corrige ferait perdre le champ.
  const [open] = useState(isNew || invalid);
  return (
    <details open={open} className="group border-line border-b">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 pb-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 wrap-anywhere">
          <span className="font-medium">{title}</span>
          <span className="text-muted block text-[13px]">{meta}</span>
        </span>
        {invalid && <span className="text-danger text-[13px] font-medium">À corriger</span>}
        <Icon name="chevron" className="text-soft transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid gap-4 pt-1 pb-5">
        {children}
        <button
          type="button"
          className="link text-soft hover:text-ink cursor-pointer justify-self-start"
          onClick={removal.run}
        >
          {removal.label}
        </button>
      </div>
    </details>
  );
}
