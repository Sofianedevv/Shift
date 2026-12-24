'use client';

import { Notice } from '../components/notice';

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <Notice role="alert" title="Cette page n’a pas pu être chargée">
      <p>
        L’API ne répond pas ou a renvoyé une erreur. Vos données enregistrées ne sont pas touchées.
      </p>
      <button
        type="button"
        className="button mt-4"
        onClick={() => {
          retry();
        }}
      >
        Réessayer
      </button>
    </Notice>
  );
}
