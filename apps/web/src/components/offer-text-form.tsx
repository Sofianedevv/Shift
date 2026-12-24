'use client';

import { offerContentSchema } from '@shift/shared';
import { type SubmitEvent, useState, useTransition } from 'react';
import { importFromText } from '../lib/actions';
import { CONTRACT_LABELS, REMOTE_LABELS } from '../lib/labels';
import { describeIssue, type FieldErrors, fieldErrors } from '../lib/validation';
import { SelectField } from './select-field';
import { TextArea, TextField } from './text-field';

function readOffer(form: FormData): unknown {
  const read = (name: string) => {
    const value = form.get(name);
    return typeof value === 'string' ? value.trim() : '';
  };
  return {
    title: read('title'),
    company: read('company') || null,
    location: read('location') || null,
    remoteMode: read('remoteMode'),
    contractType: read('contractType'),
    applyUrl: read('applyUrl') || null,
    applyEmail: read('applyEmail') || null,
    descriptionRaw: read('descriptionRaw'),
    stackTags: read('stackTags')
      .split(',')
      .map((tag) => tag.trim())
      .filter((tag) => tag !== ''),
  };
}

export function OfferTextForm() {
  const [errors, setErrors] = useState<FieldErrors>(new Map());
  const [failure, setFailure] = useState<string>();
  const [pending, startTransition] = useTransition();

  // `onSubmit` plutôt que `action` : React viderait les champs après un refus.
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = offerContentSchema.safeParse(readOffer(new FormData(event.currentTarget)), {
      error: describeIssue,
    });
    setErrors(fieldErrors(result.error));
    if (!result.success) return;
    startTransition(async () => {
      setFailure((await importFromText(result.data))?.error);
    });
  }

  return (
    <form noValidate onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <TextField label="Poste" name="title" error={errors.get('title')} />
      <TextField label="Entreprise" name="company" error={errors.get('company')} />
      <TextField label="Lieu" name="location" error={errors.get('location')} />
      <TextField
        label="Technologies"
        name="stackTags"
        hint="Séparées par des virgules"
        error={errors.get('stackTags')}
      />
      <SelectField
        label="Contrat"
        name="contractType"
        options={CONTRACT_LABELS}
        defaultValue="UNKNOWN"
      />
      <SelectField
        label="Lieu de travail"
        name="remoteMode"
        options={REMOTE_LABELS}
        defaultValue="UNKNOWN"
      />
      <TextField
        label="Adresse pour postuler"
        name="applyUrl"
        type="url"
        placeholder="https://"
        error={errors.get('applyUrl')}
      />
      <TextField
        label="E-mail pour postuler"
        name="applyEmail"
        type="email"
        error={errors.get('applyEmail')}
      />
      <TextArea
        className="sm:col-span-2"
        label="Texte de l’annonce"
        name="descriptionRaw"
        rows={12}
        error={errors.get('descriptionRaw')}
      />
      <div className="grid justify-items-start gap-3 sm:col-span-2">
        <button type="submit" disabled={pending} className="button button-primary">
          {pending ? 'Import…' : 'Importer ce texte'}
        </button>
        {failure !== undefined && (
          <p role="alert" className="text-danger text-sm">
            {failure}
          </p>
        )}
      </div>
    </form>
  );
}
