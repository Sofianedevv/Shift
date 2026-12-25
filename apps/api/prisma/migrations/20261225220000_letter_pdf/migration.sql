ALTER TABLE "PdfRender" ADD COLUMN "letterFileName" TEXT,
ADD COLUMN "letterInputHash" TEXT;

-- Les lettres déjà rédigées reçoivent leur PDF à la prochaine reprise. Un dossier validé ne change pas.
UPDATE "PdfRender" p
SET "status" = 'PENDING', "attempts" = 0, "updatedAt" = CURRENT_TIMESTAMP
FROM "ApplicationRevision" r
JOIN "ApplicationDraft" d ON d."id" = r."draftId"
WHERE p."revisionId" = r."id"
  AND p."status" = 'SUCCEEDED'
  AND d."status" = 'PREPARING'
  AND r."content" ->> 'coverLetter' IS NOT NULL;
