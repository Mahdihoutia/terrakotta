-- Migration manuelle — 2026-12-18
-- Kilowater est exclusivement B2B : suppression des colonnes « foyer demandeur »
-- (catégorie MaPrimeRénov' particuliers) ajoutées par 2026_05_10_add_foyer_demandeur.sql.
-- Le code ne lit ni n'écrit plus ces colonnes (schéma Prisma, API, formulaires).
--
-- ⚠️ DESTRUCTIF — les données de ces colonnes sont perdues.
-- Pré-requis :
--   1. la version du dashboard qui n'utilise plus ces colonnes est déployée en production
--      (la base Supabase est partagée entre local et production) ;
--   2. accord explicite du propriétaire ;
--   3. (optionnel) sauvegarde des valeurs, cf. requête ci-dessous.
--
-- Sauvegarde éventuelle avant exécution :
--   SELECT id, nb_personnes_foyer, rfr_foyer, zone_revenu_foyer
--   FROM projets
--   WHERE nb_personnes_foyer IS NOT NULL OR rfr_foyer IS NOT NULL OR zone_revenu_foyer IS NOT NULL;
--
-- À exécuter :
--   npx prisma db execute --file prisma/migrations/_manual/2026_12_18_drop_foyer_demandeur.sql --schema prisma/schema.prisma
-- Après :  npx prisma generate

BEGIN;

ALTER TABLE "projets"
  DROP COLUMN IF EXISTS "nb_personnes_foyer",
  DROP COLUMN IF EXISTS "rfr_foyer",
  DROP COLUMN IF EXISTS "zone_revenu_foyer";

-- L'enum n'est plus référencé par aucune colonne.
DROP TYPE IF EXISTS "ZoneRevenuFoyer";

COMMIT;
