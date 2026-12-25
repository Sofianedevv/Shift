'use client';

import { type ReactNode, useActionState } from 'react';
import type { ActionState } from '../lib/actions';

/** Formulaire relié à une action serveur : attente, erreur et confirmation éventuelle. */
export function ActionForm({
  action,
  submitLabel,
  pendingLabel,
  confirmation,
  primary = false,
  children,
}: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  submitLabel: string;
  pendingLabel: string;
  confirmation?: string;
  primary?: boolean;
  children?: ReactNode;
}) {
  const [state, submit, pending] = useActionState(action, null);
  return (
    <form
      action={submit}
      onSubmit={(event) => {
        if (confirmation !== undefined && !window.confirm(confirmation)) event.preventDefault();
      }}
      className="grid justify-items-start gap-3"
    >
      {children}
      <button
        type="submit"
        disabled={pending}
        className={primary ? 'button button-primary' : 'button'}
      >
        {pending ? pendingLabel : submitLabel}
      </button>
      {state && (
        <p role="alert" className="text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}
