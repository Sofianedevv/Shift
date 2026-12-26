-- CreateEnum
CREATE TYPE "ResumeDesign" AS ENUM ('CLASSIC', 'MODERN', 'EDITORIAL');

-- AlterTable
ALTER TABLE "ApplicationRevision" ADD COLUMN     "design" "ResumeDesign" NOT NULL DEFAULT 'CLASSIC';
