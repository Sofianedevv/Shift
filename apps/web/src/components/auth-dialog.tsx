'use client';

import { useRouter } from 'next/navigation';
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { AuthForm, type AuthMode } from './auth-form';
import { Sheet } from './ui/sheet';

type AuthRequest = { mode: AuthMode; next: string };

const AuthContext = createContext<((request: AuthRequest) => void) | null>(null);

function AuthDialog({ mode: initialMode, next, onClose }: AuthRequest & { onClose: () => void }) {
  const [mode, setMode] = useState(initialMode);
  const content = useRef<HTMLDivElement>(null);
  // Après l'ouverture par `Sheet`, qui met le focus sur « Fermer », et à chaque changement de formulaire.
  useEffect(() => {
    content.current?.querySelector('input')?.focus();
  }, [mode]);
  return (
    <Sheet
      open
      side="compact"
      label={mode === 'login' ? 'Connexion' : 'Inscription'}
      onClose={onClose}
    >
      <div ref={content}>
        <AuthForm key={mode} mode={mode} next={next} onModeChange={setMode} />
      </div>
    </Sheet>
  );
}

/** Ouvre la connexion et l'inscription devant la page en cours. */
export function AuthProvider({ visitor, children }: { visitor: boolean; children: ReactNode }) {
  const [request, setRequest] = useState<AuthRequest | null>(null);
  // La connexion peut ramener à la même page, sans rien démonter : la modale se ferme ici.
  if (request && !visitor) setRequest(null);
  return (
    <AuthContext value={setRequest}>
      {children}
      {request && (
        <AuthDialog
          {...request}
          onClose={() => {
            setRequest(null);
          }}
        />
      )}
    </AuthContext>
  );
}

export function AuthButton({
  mode,
  next,
  className,
  shortcut,
  children,
}: {
  mode: AuthMode;
  /** Où aller ensuite ; sinon, on reste sur la page en cours. */
  next?: string;
  className: string;
  shortcut?: string;
  children: ReactNode;
}) {
  const open = useContext(AuthContext);
  if (!open) throw new Error('AuthButton doit être dans AuthProvider.');
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-keyshortcuts={shortcut}
      className={className}
      onClick={() => {
        open({ mode, next: next ?? `${window.location.pathname}${window.location.search}` });
      }}
    >
      {children}
    </button>
  );
}

/** Adresse ouverte directement ou après une session expirée : fermer mène à l'accueil. */
export function StandaloneAuth(request: AuthRequest) {
  const router = useRouter();
  return (
    <AuthDialog
      {...request}
      onClose={() => {
        router.replace('/');
      }}
    />
  );
}
