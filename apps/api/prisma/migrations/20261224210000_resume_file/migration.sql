-- AlterTable
ALTER TABLE "ApplicationRevision" ADD COLUMN     "resumeFileId" UUID;

-- CreateTable
CREATE TABLE "ResumeFile" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "fileName" TEXT NOT NULL,
    "content" BYTEA NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResumeFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ResumeFile_userId_createdAt_idx" ON "ResumeFile"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ApplicationRevision_resumeFileId_idx" ON "ApplicationRevision"("resumeFileId");

-- AddForeignKey
ALTER TABLE "ResumeFile" ADD CONSTRAINT "ResumeFile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationRevision" ADD CONSTRAINT "ApplicationRevision_resumeFileId_fkey" FOREIGN KEY ("resumeFileId") REFERENCES "ResumeFile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
