-- CreateTable
CREATE TABLE "ResumeImport" (
    "id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "status" "RunStatus" NOT NULL DEFAULT 'PENDING',
    "token" UUID,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "failureReason" TEXT,
    "draft" JSONB,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "ResumeImport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ResumeImport_status_updatedAt_idx" ON "ResumeImport"("status", "updatedAt");
