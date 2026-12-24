import { type ComponentProps, useId } from 'react';

/** Liste à choix fermé ; `options` associe chaque valeur à son libellé. */
export function SelectField({
  label,
  options,
  emptyLabel,
  ...props
}: ComponentProps<'select'> & {
  label: string;
  options: Record<string, string>;
  emptyLabel?: string;
}) {
  const id = useId();
  return (
    <div className="grid content-start gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select {...props} id={id} className="control h-9 py-0">
        {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
        {Object.entries(options).map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}
