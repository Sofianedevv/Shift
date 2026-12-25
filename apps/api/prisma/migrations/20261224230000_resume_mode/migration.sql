-- CreateEnum
CREATE TYPE "ResumeMode" AS ENUM ('TAILORED', 'OPTIMIZED', 'IMPORTED');

-- AlterTable
ALTER TABLE "ApplicationRevision" ADD COLUMN     "resumeMode" "ResumeMode" NOT NULL DEFAULT 'TAILORED';

UPDATE "ApplicationRevision" SET "resumeMode" = 'IMPORTED' WHERE "resumeFileId" IS NOT NULL;
