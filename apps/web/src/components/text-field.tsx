import { type ComponentProps, type ReactNode, useId } from 'react';

type Labelled = { label: string; error?: string | undefined; hint?: string | undefined };

type Control = { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined };

function Field({
  label,
  error,
  hint,
  className = '',
  children,
}: Labelled & { className?: string | undefined; children: (control: Control) => ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  const noteId = note === undefined ? undefined : `${id}-note`;
  return (
    <div className={`grid content-start gap-1 ${className}`}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children({ id, 'aria-invalid': error !== undefined, 'aria-describedby': noteId })}
      {note !== undefined && (
        <p
          id={noteId}
          className={`text-[13px] ${error === undefined ? 'text-muted' : 'text-danger'}`}
        >
          {note}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  error,
  hint,
  className,
  ...props
}: Labelled & ComponentProps<'input'>) {
  return (
    <Field {...{ label, error, hint, className }}>
      {(control) => <input {...props} {...control} className="control h-9" />}
    </Field>
  );
}

export function TextArea({
  label,
  error,
  hint,
  className,
  ...props
}: Labelled & ComponentProps<'textarea'>) {
  return (
    <Field {...{ label, error, hint, className }}>
      {(control) => <textarea rows={3} {...props} {...control} className="control" />}
    </Field>
  );
}
