-- 2026_12_27_add_sites.sql
-- Sites de chantier : plusieurs adresses par client, choisies à la création d'un projet.
-- Purement additif : la version déployée continue de fonctionner. Idempotent.

BEGIN;

CREATE TABLE IF NOT EXISTS "sites" (
  "id"          TEXT PRIMARY KEY,
  "client_id"   TEXT NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "nom"         TEXT,
  "adresse"     TEXT NOT NULL,
  "code_postal" TEXT,
  "ville"       TEXT,
  "notes"       TEXT,
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at"  TIMESTAMP(3)
);
CREATE INDEX IF NOT EXISTS "sites_client_id_idx"  ON "sites" ("client_id");
CREATE INDEX IF NOT EXISTS "sites_deleted_at_idx" ON "sites" ("deleted_at");

ALTER TABLE "projets"
  ADD COLUMN IF NOT EXISTS "site_id" TEXT REFERENCES "sites"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "projets_site_id_idx" ON "projets" ("site_id");

-- Reprise : un site par adresse de chantier distincte déjà saisie chez un client.
INSERT INTO "sites" ("id", "client_id", "adresse")
SELECT gen_random_uuid()::text, d."client_id", d."adresse"
FROM (
  SELECT DISTINCT "client_id", btrim("adresse_chantier") AS "adresse"
  FROM "projets"
  WHERE "site_id" IS NULL AND "deleted_at" IS NULL AND btrim(coalesce("adresse_chantier", '')) <> ''
) d
WHERE NOT EXISTS (
  SELECT 1 FROM "sites" s WHERE s."client_id" = d."client_id" AND s."adresse" = d."adresse"
);

UPDATE "projets" p
SET "site_id" = s."id"
FROM "sites" s
WHERE p."site_id" IS NULL AND s."deleted_at" IS NULL
  AND s."client_id" = p."client_id" AND s."adresse" = btrim(p."adresse_chantier");

COMMIT;
