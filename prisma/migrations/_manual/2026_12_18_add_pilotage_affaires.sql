-- 2026_12_18_add_pilotage_affaires.sql
-- Lots 1 et 2 du pilotage d'activité :
--   * interlocuteurs (plusieurs personnes par compte client)
--   * journal d'activité (appels, e-mails, notes, changements de phase)
--   * phase métier des affaires + date d'entrée dans la phase + fiche CEE
--   * intervenants d'une affaire (installateur RGE, obligé…)
--   * pièces du dossier CEE (statut + date du document)
-- Purement additif : aucune colonne existante n'est supprimée, la version
-- déployée continue de fonctionner. Idempotent (IF NOT EXISTS / ON CONFLICT).
--
-- À exécuter dans Supabase SQL Editor (ou psql) puis lancer `npx prisma generate`.

BEGIN;

-- ─── Enums ──────────────────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE "ProjetPhase" AS ENUM ('QUALIFICATION', 'VISITE', 'ETUDE', 'OFFRE_SIGNEE', 'TRAVAUX', 'RECEPTION', 'DOSSIER_CEE', 'SOLDE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ActiviteType" AS ENUM ('NOTE', 'APPEL', 'EMAIL', 'VISITE', 'REUNION', 'PHASE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "IntervenantRole" AS ENUM ('INSTALLATEUR', 'BUREAU_ETUDE', 'OBLIGE', 'MAITRE_OEUVRE', 'SYNDIC', 'GESTIONNAIRE', 'AUTRE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PieceStatut" AS ENUM ('A_FOURNIR', 'RECUE', 'VALIDEE', 'NON_APPLICABLE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ─── Colonnes ajoutées ──────────────────────────────────────────
ALTER TABLE "clients" ALTER COLUMN "type" SET DEFAULT 'PROFESSIONNEL';

ALTER TABLE "projets"
  ADD COLUMN IF NOT EXISTS "phase"        "ProjetPhase" NOT NULL DEFAULT 'QUALIFICATION',
  ADD COLUMN IF NOT EXISTS "phase_depuis" TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN IF NOT EXISTS "fiche_cee"    TEXT;

ALTER TABLE "jalons" ADD COLUMN IF NOT EXISTS "phase" "ProjetPhase";

-- ─── Tables ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "interlocuteurs" (
  "id"         TEXT PRIMARY KEY,
  "client_id"  TEXT NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "nom"        TEXT NOT NULL,
  "prenom"     TEXT,
  "role"       TEXT,
  "email"      TEXT,
  "telephone"  TEXT,
  "principal"  BOOLEAN NOT NULL DEFAULT false,
  "notes"      TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMP(3)
);
CREATE INDEX IF NOT EXISTS "interlocuteurs_client_id_idx"  ON "interlocuteurs" ("client_id");
CREATE INDEX IF NOT EXISTS "interlocuteurs_deleted_at_idx" ON "interlocuteurs" ("deleted_at");

CREATE TABLE IF NOT EXISTS "activites" (
  "id"               TEXT PRIMARY KEY,
  "type"             "ActiviteType" NOT NULL DEFAULT 'NOTE',
  "contenu"          TEXT NOT NULL,
  "date"             TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "client_id"        TEXT REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "projet_id"        TEXT REFERENCES "projets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "interlocuteur_id" TEXT REFERENCES "interlocuteurs"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "created_at"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at"       TIMESTAMP(3)
);
CREATE INDEX IF NOT EXISTS "activites_client_id_date_idx" ON "activites" ("client_id", "date");
CREATE INDEX IF NOT EXISTS "activites_projet_id_date_idx" ON "activites" ("projet_id", "date");

CREATE TABLE IF NOT EXISTS "projet_intervenants" (
  "id"         TEXT PRIMARY KEY,
  "projet_id"  TEXT NOT NULL REFERENCES "projets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "role"       "IntervenantRole" NOT NULL,
  "societe"    TEXT,
  "nom"        TEXT,
  "email"      TEXT,
  "telephone"  TEXT,
  "reference"  TEXT,
  "notes"      TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "projet_intervenants_projet_id_idx" ON "projet_intervenants" ("projet_id");

CREATE TABLE IF NOT EXISTS "pieces_dossier" (
  "id"            TEXT PRIMARY KEY,
  "projet_id"     TEXT NOT NULL REFERENCES "projets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "code"          TEXT NOT NULL,
  "statut"        "PieceStatut" NOT NULL DEFAULT 'A_FOURNIR',
  "date_document" TIMESTAMP(3),
  "commentaire"   TEXT,
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "pieces_dossier_projet_id_code_key" ON "pieces_dossier" ("projet_id", "code");

-- ─── Reprise des données existantes ─────────────────────────────

-- Phase initiale déduite de l'ancien statut (à ajuster ensuite dans le cockpit).
UPDATE "projets"
SET "phase" = CASE "statut"
                WHEN 'TERMINE'  THEN 'SOLDE'::"ProjetPhase"
                WHEN 'EN_COURS' THEN 'ETUDE'::"ProjetPhase"
                ELSE 'QUALIFICATION'::"ProjetPhase"
              END,
    "phase_depuis" = "updated_at"
WHERE "phase" = 'QUALIFICATION' AND "phase_depuis" >= (CURRENT_TIMESTAMP - INTERVAL '1 hour');

-- Fiche CEE principale = première aide CEE renseignée du projet.
UPDATE "projets" p
SET "fiche_cee" = a."fiche"
FROM (
  SELECT DISTINCT ON ("projet_id") "projet_id", "fiche"
  FROM "aides"
  WHERE "type" = 'CEE' AND "fiche" IS NOT NULL AND "deleted_at" IS NULL
  ORDER BY "projet_id", "created_at"
) a
WHERE a."projet_id" = p."id" AND p."fiche_cee" IS NULL;

-- Interlocuteur principal créé à partir de la personne déjà saisie sur le compte.
INSERT INTO "interlocuteurs" ("id", "client_id", "nom", "prenom", "role", "email", "telephone", "principal")
SELECT gen_random_uuid()::text, c."id", c."nom", c."prenom", c."fonction", c."email", c."telephone", true
FROM "clients" c
WHERE c."deleted_at" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "interlocuteurs" i WHERE i."client_id" = c."id");

COMMIT;
