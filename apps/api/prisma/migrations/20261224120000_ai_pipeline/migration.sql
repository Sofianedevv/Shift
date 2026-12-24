-- CreateEnum
CREATE TYPE "RevisionVerdict" AS ENUM ('ACCEPTED', 'REJECTED');

-- DropForeignKey
ALTER TABLE "ApplicationDraft" DROP CONSTRAINT "ApplicationDraft_masterProfileId_fkey";

-- DropIndex
DROP INDEX "ApplicationDraft_masterProfileId_idx";

-- AlterTable
ALTER TABLE "MasterProfile" ADD COLUMN     "embedding" vector(1536);

-- AlterTable
ALTER TABLE "JobMatch" ADD COLUMN     "claimedAt" TIMESTAMPTZ,
ADD COLUMN     "failureReason" TEXT,
ADD COLUMN     "matchedSkills" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "ApplicationDraft" DROP COLUMN "coverLetter",
DROP COLUMN "masterProfileId",
DROP COLUMN "pdfPath",
DROP COLUMN "tailoredResume";

-- CreateTable
CREATE TABLE "ApplicationRevision" (
    "id" UUID NOT NULL,
    "draftId" UUID NOT NULL,
    "masterProfileId" UUID NOT NULL,
    "offerSnapshot" JSONB NOT NULL,
    "withCoverLetter" BOOLEAN NOT NULL,
    "status" "RunStatus" NOT NULL DEFAULT 'PENDING',
    "token" UUID,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "failureReason" TEXT,
    "verdict" "RevisionVerdict",
    "content" JSONB,
    "issues" JSONB NOT NULL DEFAULT '[]',
    "model" TEXT,
    "promptVersion" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "ApplicationRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PdfRender" (
    "id" UUID NOT NULL,
    "revisionId" UUID NOT NULL,
    "status" "RunStatus" NOT NULL DEFAULT 'PENDING',
    "token" UUID,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "failureReason" TEXT,
    "fileName" TEXT,
    "path" TEXT,
    "pageCount" INTEGER,
    "templateVersion" TEXT,
    "inputHash" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "PdfRender_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ApplicationRevision_draftId_idx" ON "ApplicationRevision"("draftId");

-- CreateIndex
CREATE INDEX "ApplicationRevision_masterProfileId_idx" ON "ApplicationRevision"("masterProfileId");

-- CreateIndex
CREATE INDEX "ApplicationRevision_status_updatedAt_idx" ON "ApplicationRevision"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PdfRender_revisionId_key" ON "PdfRender"("revisionId");

-- CreateIndex
CREATE INDEX "PdfRender_status_updatedAt_idx" ON "PdfRender"("status", "updatedAt");

-- AddForeignKey
ALTER TABLE "ApplicationRevision" ADD CONSTRAINT "ApplicationRevision_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "ApplicationDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationRevision" ADD CONSTRAINT "ApplicationRevision_masterProfileId_fkey" FOREIGN KEY ("masterProfileId") REFERENCES "MasterProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PdfRender" ADD CONSTRAINT "PdfRender_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "ApplicationRevision"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Prisma ne compare pas les types `Unsupported` : écrit à la main.
ALTER TABLE "JobOffer" ALTER COLUMN "embedding" TYPE vector(1536);
