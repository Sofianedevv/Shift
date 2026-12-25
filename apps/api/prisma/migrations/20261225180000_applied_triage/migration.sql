-- AlterEnum
ALTER TYPE "TriageDecision" ADD VALUE 'APPLIED';

-- Les motifs enregistrés avec les scores nomment aussi le « CV maître », renommé « profil ».
UPDATE "JobMatch" SET "breakdown" = replace("breakdown"::text, 'CV maître', 'profil')::jsonb
WHERE "breakdown"::text LIKE '%CV maître%';
