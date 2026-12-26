'use client';

import { loginSchema, registerSchema } from '@shift/shared';
import { type SubmitEvent, useState, useTransition } from 'react';
import type { ActionState } from '../lib/attempt';
import { signIn, signUp } from '../lib/auth-actions';
import { describeIssue, type FieldErrors, fieldErrors } from '../lib/validation';
import { TextField } from './ui/fields';

const COPY = {
  login: {
    intro: 'Retrouvez votre profil, votre liste d’offres et vos dossiers.',
    submit: 'Se connecter',
    pending: 'Connexion…',
    question: 'Pas encore de compte ?',
    other: 'S’inscrire',
    otherMode: 'register',
  },
  register: {
    intro:
      'Créez votre compte, déposez votre CV, et vos offres sont classées. Shift n’envoie rien à votre place.',
    submit: 'Créer mon compte',
    pending: 'Création…',
    question: 'Déjà un compte ?',
    other: 'Se connecter',
    otherMode: 'login',
  },
} as const;

export type AuthMode = keyof typeof COPY;

export function AuthForm({
  mode,
  next,
  onModeChange,
}: {
  mode: AuthMode;
  next: string;
  onModeChange: (mode: AuthMode) => void;
}) {
  const copy = COPY[mode];
  /** Nul avant le premier envoi : rien n'est signalé pendant la première saisie. */
  const [errors, setErrors] = useState<FieldErrors | null>(null);
  const [failure, setFailure] = useState<ActionState>(null);
  const [shown, setShown] = useState(false);
  const [pending, startTransition] = useTransition();

  const read = (target: HTMLFormElement) => Object.fromEntries(new FormData(target));

  function check(target: HTMLFormElement) {
    const schema = mode === 'login' ? loginSchema : registerSchema;
    return fieldErrors(schema.safeParse(read(target), { error: describeIssue }).error);
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const found = check(target);
    setErrors(found);
    setFailure(null);
    const [first] = found.keys();
    if (first !== undefined) {
      target.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
      return;
    }
    // En clair, le navigateur le garderait dans son historique de saisie.
    setShown(false);
    const values = read(target);
    startTransition(async () => {
      setFailure(
        mode === 'login'
          ? await signIn(loginSchema.parse(values), next)
          : await signUp(registerSchema.parse(values), next),
      );
    });
  }

  return (
    <div className="step-enter grid gap-6 px-5 py-6">
      <p className="text-soft">{copy.intro}</p>
      <form
        noValidate
        onSubmit={submit}
        onChange={(event) => {
          if (errors) setErrors(check(event.currentTarget));
        }}
        className="grid gap-5 [&_.control]:h-11"
      >
        {mode === 'register' && (
          <TextField
            label="Nom complet"
            name="fullName"
            autoComplete="name"
            required
            error={errors?.get('fullName')}
          />
        )}
        <TextField
          label="Adresse e-mail"
          name="email"
          type="email"
          autoComplete="email"
          required
          error={errors?.get('email')}
        />
        <div className="relative">
          <TextField
            label="Mot de passe"
            name="password"
            type={shown ? 'text' : 'password'}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            required
            hint={
              mode === 'register'
                ? '12 caractères au moins, dont une lettre et un chiffre'
                : undefined
            }
            error={errors?.get('password')}
          />
          <button
            type="button"
            className="link text-soft absolute -top-0.5 right-0 h-6 cursor-pointer text-[13px]"
            onClick={() => {
              setShown(!shown);
            }}
          >
            {shown ? 'Masquer' : 'Afficher'}
            <span className="sr-only"> le mot de passe</span>
          </button>
        </div>
        {failure && (
          <p role="alert" className="text-danger">
            {failure.error}
          </p>
        )}
        <button type="submit" disabled={pending} className="button button-primary h-11">
          {pending ? copy.pending : copy.submit}
        </button>
      </form>
      <p className="text-soft text-center">
        {copy.question}{' '}
        <button
          type="button"
          className="link text-ink cursor-pointer font-medium"
          onClick={() => {
            onModeChange(copy.otherMode);
          }}
        >
          {copy.other}
        </button>
      </p>
    </div>
  );
}
