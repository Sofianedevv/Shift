'use client';

import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { Icon } from './icon';

type Toast = {
  message: string;
  detail?: string;
  /** Une erreur reste affichée jusqu'à sa fermeture. */
  tone?: 'danger';
  action?: { label: string; run: () => void };
};

const DURATION_MS = 6_000;
const MAX_VISIBLE = 3;

const ToastContext = createContext<(toast: Toast) => void>(() => {
  throw new Error('useToast doit être appelé sous ToastProvider.');
});

export function useToast() {
  return use(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<(Toast & { id: number })[]>([]);
  const lastId = useRef(0);
  const show = useCallback((toast: Toast) => {
    lastId.current += 1;
    const id = lastId.current;
    setToasts((shown) => [...shown.slice(1 - MAX_VISIBLE), { ...toast, id }]);
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-20 grid gap-2 sm:left-auto sm:w-80 lg:bottom-13"
      >
        {toasts.map(({ id, ...toast }) => (
          <ToastCard
            key={id}
            {...toast}
            onClose={() => {
              setToasts((shown) => shown.filter((other) => other.id !== id));
            }}
          />
        ))}
      </div>
    </ToastContext>
  );
}

function ToastCard({ message, detail, tone, action, onClose }: Toast & { onClose: () => void }) {
  const [held, setHeld] = useState(false);
  const close = useEffectEvent(onClose);
  // Le survol ou le focus suspend le délai : « Annuler » reste atteignable (WCAG 2.2.1).
  useEffect(() => {
    if (held || tone === 'danger') return;
    const timer = setTimeout(close, DURATION_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [held, tone]);

  const hold = () => {
    setHeld(true);
  };
  const release = () => {
    setHeld(false);
  };
  return (
    <div
      onMouseEnter={hold}
      onMouseLeave={release}
      onFocus={hold}
      onBlur={release}
      className="border-line bg-card pointer-events-auto flex items-start gap-3 rounded-xl border py-2 pr-2 pl-4 shadow-[0_4px_16px_rgb(17_24_39/0.08)] transition-[opacity,translate] duration-150 starting:translate-y-2 starting:opacity-0"
    >
      <div className={`min-w-0 flex-1 py-1 wrap-anywhere ${tone ? 'text-danger' : ''}`}>
        <p className="font-medium">{message}</p>
        {detail !== undefined && <p className="text-soft mt-1 text-[13px]">{detail}</p>}
      </div>
      {action && (
        <button
          type="button"
          className="button h-7 px-2.5 text-[13px]"
          onClick={() => {
            action.run();
            onClose();
          }}
        >
          {action.label}
        </button>
      )}
      <button
        type="button"
        aria-label="Fermer"
        className="button button-quiet size-7 px-0"
        onClick={onClose}
      >
        <Icon name="close" />
      </button>
    </div>
  );
}
