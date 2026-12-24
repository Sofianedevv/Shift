import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '../../../components/action-form';
import { OfferTextForm } from '../../../components/offer-text-form';
import { TextField } from '../../../components/text-field';
import { importFromUrl } from '../../../lib/actions';
import { requireUserId } from '../../../lib/session';

export const metadata: Metadata = { title: 'Importer une offre' };

export default async function ImportPage() {
  await requireUserId();
  return (
    <div className="max-w-3xl">
      <Link href="/jobs" className="link text-sm">
        Offres
      </Link>
      <h1 className="mt-4">Importer une offre</h1>
      <section className="panel mt-8 p-6">
        <h2>Depuis une adresse</h2>
        <p className="text-soft mt-1 mb-4">
          Fonctionne avec les sites qui publient leurs annonces au format schema.org. Sinon, collez
          le texte ci-dessous.
        </p>
        <ActionForm action={importFromUrl} submitLabel="Lire la page" pendingLabel="Envoi…" primary>
          <TextField
            className="w-full"
            label="Adresse de l’annonce"
            name="url"
            type="url"
            placeholder="https://"
            maxLength={2000}
            required
          />
        </ActionForm>
      </section>
      <section className="panel mt-6 p-6">
        <h2 className="mb-4">Depuis un texte</h2>
        <OfferTextForm />
      </section>
    </div>
  );
}
