-- Contrat des offres déjà collectées, lu dans l'intitulé puis le texte : mêmes règles que `contractOf`.
UPDATE "JobOffer" SET "contractType" = found."contract"::"ContractType"
FROM (
  SELECT "id", CASE
    WHEN "title" ~* 'alternance|apprenti|\y(ausbildung|azubi)\y' THEN 'APPRENTICESHIP'
    WHEN "title" ~* '(?<!(early|late|growth|seed)[ -])\y(stage|stagiaire|intern|internship)\y|praktik' THEN 'INTERNSHIP'
    WHEN "title" ~* 'freelance|contractor|ind[ée]pendant' THEN 'FREELANCE'
    WHEN "title" ~* '\ycdd\y|temporary|fixed.term|\ybefristet' THEN 'CDD'
    WHEN "title" ~* '\ycdi\y|permanent' THEN 'CDI'
    WHEN "descriptionRaw" ~ '\yCDI\y'
      AND "descriptionRaw" !~* '\y(cdd|stage|alternance|freelance)\y' THEN 'CDI'
  END AS "contract"
  FROM "JobOffer" WHERE "contractType" = 'UNKNOWN'
) found
WHERE found."id" = "JobOffer"."id" AND found."contract" IS NOT NULL;

-- Le tri par contrat et par lieu change, ainsi que le barème du score : le worker les recalcule.
DELETE FROM "JobMatch";
