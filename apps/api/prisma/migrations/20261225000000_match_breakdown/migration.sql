-- CreateEnum
CREATE TYPE "TriageDecision" AS ENUM ('KEPT', 'PASSED');

-- Résultats dérivés de l'offre et du profil : le worker les recalcule avec le nouveau score.
DELETE FROM "JobMatch";

-- AlterTable
ALTER TABLE "JobMatch" DROP COLUMN "claimedAt",
DROP COLUMN "failureReason",
ADD COLUMN     "breakdown" JSONB NOT NULL,
ADD COLUMN     "similarity" DOUBLE PRECISION,
ALTER COLUMN "score" SET NOT NULL,
ALTER COLUMN "score" SET DATA TYPE INTEGER;

-- CreateTable
CREATE TABLE "OfferTriage" (
    "userId" UUID NOT NULL,
    "jobOfferId" UUID NOT NULL,
    "decision" "TriageDecision" NOT NULL,

    CONSTRAINT "OfferTriage_pkey" PRIMARY KEY ("userId","jobOfferId")
);

-- CreateIndex
CREATE INDEX "OfferTriage_jobOfferId_idx" ON "OfferTriage"("jobOfferId");

-- AddForeignKey
ALTER TABLE "OfferTriage" ADD CONSTRAINT "OfferTriage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferTriage" ADD CONSTRAINT "OfferTriage_jobOfferId_fkey" FOREIGN KEY ("jobOfferId") REFERENCES "JobOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
