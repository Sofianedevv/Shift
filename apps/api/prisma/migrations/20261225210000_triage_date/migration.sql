-- La date des tris déjà faits est inconnue : ils prennent celle de cette migration.
ALTER TABLE "OfferTriage" ADD COLUMN "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
