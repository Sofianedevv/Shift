import type { Metadata } from 'next';
import { ActionForm } from '../../../components/action-form';
import { OfferTextForm } from '../../../components/offer-text-form';
import { TopBar } from '../../../components/top-bar';
import { TextField } from '../../../components/ui/fields';
import { importFromUrl } from '../../../lib/actions';
import { requireUserId } from '../../../lib/session';

export const metadata: Metadata = { title: 'Importer une offre' };

export default async function ImportPage() {
  await requireUserId();
  return (
    <>
      <TopBar title="Offres" back="/jobs" />
      <div className="mx-auto max-w-3xl px-4 py-6 lg:px-6">
        <h1 className="text-xl leading-7">Importer une offre</h1>
        <div className="panel divide-line mt-6 divide-y">
          <section className="p-5 lg:p-6">
            <h2>Depuis une adresse</h2>
            <p className="text-soft mt-1 mb-4">
              Fonctionne avec les sites qui publient leurs annonces au format schema.org. Sinon,
              collez le texte plus bas.
            </p>
            <ActionForm
              action={importFromUrl}
              submitLabel="Lire la page"
              pendingLabel="Envoi…"
              primary
            >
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
          <section className="p-5 lg:p-6">
            <h2 className="mb-4">Depuis un texte</h2>
            <OfferTextForm />
          </section>
        </div>
      </div>
    </>
  );
}
