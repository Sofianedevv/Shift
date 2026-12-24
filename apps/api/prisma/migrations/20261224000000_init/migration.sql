CREATE EXTENSION IF NOT EXISTS vector;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "RemoteMode" AS ENUM ('ONSITE', 'HYBRID', 'REMOTE', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "ContractType" AS ENUM ('CDI', 'CDD', 'FREELANCE', 'INTERNSHIP', 'APPRENTICESHIP', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "RunStatus" AS ENUM ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "DraftStatus" AS ENUM ('NEW', 'PREPARING', 'READY_TO_SEND', 'SENT', 'ARCHIVED');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterProfile" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MasterProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobOffer" (
    "id" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "externalId" TEXT,
    "title" TEXT NOT NULL,
    "company" TEXT,
    "location" TEXT,
    "remoteMode" "RemoteMode" NOT NULL,
    "contractType" "ContractType" NOT NULL,
    "applyUrl" TEXT,
    "applyEmail" TEXT,
    "descriptionRaw" TEXT NOT NULL,
    "stackTags" TEXT[],
    "embedding" vector,
    "dedupHash" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobMatch" (
    "id" UUID NOT NULL,
    "masterProfileId" UUID NOT NULL,
    "jobOfferId" UUID NOT NULL,
    "score" DOUBLE PRECISION,
    "prefilterPassed" BOOLEAN NOT NULL,
    "justification" TEXT NOT NULL,
    "gaps" TEXT[],
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationDraft" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "masterProfileId" UUID NOT NULL,
    "jobOfferId" UUID NOT NULL,
    "status" "DraftStatus" NOT NULL DEFAULT 'NEW',
    "tailoredResume" JSONB,
    "coverLetter" TEXT,
    "pdfPath" TEXT,
    "prefilledAnswers" JSONB,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "ApplicationDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IngestionRun" (
    "id" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "url" TEXT,
    "status" "RunStatus" NOT NULL DEFAULT 'PENDING',
    "token" UUID,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "failureReason" TEXT,
    "createdCount" INTEGER NOT NULL DEFAULT 0,
    "duplicateCount" INTEGER NOT NULL DEFAULT 0,
    "rejectedCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "IngestionRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "MasterProfile_userId_version_key" ON "MasterProfile"("userId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "JobOffer_dedupHash_key" ON "JobOffer"("dedupHash");

-- CreateIndex
CREATE UNIQUE INDEX "JobOffer_source_externalId_key" ON "JobOffer"("source", "externalId");

-- CreateIndex
CREATE INDEX "JobMatch_jobOfferId_idx" ON "JobMatch"("jobOfferId");

-- CreateIndex
CREATE UNIQUE INDEX "JobMatch_masterProfileId_jobOfferId_key" ON "JobMatch"("masterProfileId", "jobOfferId");

-- CreateIndex
CREATE INDEX "ApplicationDraft_masterProfileId_idx" ON "ApplicationDraft"("masterProfileId");

-- CreateIndex
CREATE INDEX "ApplicationDraft_jobOfferId_idx" ON "ApplicationDraft"("jobOfferId");

-- CreateIndex
CREATE UNIQUE INDEX "ApplicationDraft_userId_jobOfferId_key" ON "ApplicationDraft"("userId", "jobOfferId");

-- CreateIndex
CREATE INDEX "IngestionRun_status_updatedAt_idx" ON "IngestionRun"("status", "updatedAt");

-- AddForeignKey
ALTER TABLE "MasterProfile" ADD CONSTRAINT "MasterProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobMatch" ADD CONSTRAINT "JobMatch_masterProfileId_fkey" FOREIGN KEY ("masterProfileId") REFERENCES "MasterProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobMatch" ADD CONSTRAINT "JobMatch_jobOfferId_fkey" FOREIGN KEY ("jobOfferId") REFERENCES "JobOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationDraft" ADD CONSTRAINT "ApplicationDraft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationDraft" ADD CONSTRAINT "ApplicationDraft_masterProfileId_fkey" FOREIGN KEY ("masterProfileId") REFERENCES "MasterProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationDraft" ADD CONSTRAINT "ApplicationDraft_jobOfferId_fkey" FOREIGN KEY ("jobOfferId") REFERENCES "JobOffer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

