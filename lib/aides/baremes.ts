/**
 * Barèmes 2025 — CEE / Eco-PTZ / TVA réduite (cible B2B).
 *
 * Sources :
 *   - Arrêté du 22 décembre 2014 modifié (CEE) — fiches d'opérations standardisées.
 *   - Éco-PTZ (dont Éco-PTZ collectif copropriétés) — art. 244 quater U du CGI.
 *
 * IMPORTANT : ces barèmes évoluent chaque année. Versionner par année et
 * dater chaque changement explicitement.
 */

import type { GesteCode } from "./types";

export const BAREMES_VERSION = "2025-01-01";

/** Forfait d'aide applicable à un geste. */
export interface ForfaitGeste {
  /** Type d'unité du forfait. */
  unite: "M2" | "UNITE" | "FORFAIT";
  /** Plafond de surface/quantité éligible (m² ou unités). null = sans limite. */
  plafondQuantite: number | null;
  /** Montant en € par unité (ou montant global pour un forfait). */
  tarif: number;
}

/* ─── CEE — coup de pouce 2025 (forfaits indicatifs en €) ──────── */
/**
 * Forfaits CEE moyens 2025 (offre publique standard, hors bonifications
 * "Coup de pouce chauffage"). Variables selon obligé / mandataire.
 * Ces valeurs sont des ordres de grandeur réalistes pour pré-estimation
 * (barème classique, hors bonification précarité).
 */
export const FORFAITS_CEE: Partial<Record<GesteCode, ForfaitGeste>> = {
  ISOLATION_MURS_ITE: {
    unite: "M2",
    plafondQuantite: null,
    tarif: 12,
  },
  ISOLATION_MURS_ITI: {
    unite: "M2",
    plafondQuantite: null,
    tarif: 8,
  },
  ISOLATION_COMBLES: {
    unite: "M2",
    plafondQuantite: null,
    tarif: 8,
  },
  ISOLATION_PLANCHER_BAS: {
    unite: "M2",
    plafondQuantite: null,
    tarif: 10,
  },
  PAC_AIR_EAU: {
    unite: "FORFAIT",
    plafondQuantite: 1,
    tarif: 2500,
  },
  CHAUDIERE_BIOMASSE: {
    unite: "FORFAIT",
    plafondQuantite: 1,
    tarif: 2500,
  },
  POELE_GRANULES: {
    unite: "FORFAIT",
    plafondQuantite: 1,
    tarif: 500,
  },
  CHAUFFE_EAU_SOLAIRE: {
    unite: "FORFAIT",
    plafondQuantite: 1,
    tarif: 400,
  },
};

/* ─── Eco-PTZ — plafonds prêt à 0% ─────────────────────────────── */
/** Plafond Eco-PTZ par nombre d'actions. */
export const ECO_PTZ_PLAFONDS: Record<number, number> = {
  1: 15000,
  2: 25000,
  3: 30000,
};
/** Plafond bouquet rénovation globale gain ≥ 35%. */
export const ECO_PTZ_BOUQUET_GLOBAL = 50000;
/** Gestes comptés comme « action » pour le plafond Éco-PTZ (audit exclu). */
export const GESTES_ECO_PTZ: ReadonlySet<GesteCode> = new Set([
  "ISOLATION_MURS_ITE",
  "ISOLATION_MURS_ITI",
  "ISOLATION_COMBLES",
  "ISOLATION_PLANCHER_BAS",
  "ISOLATION_TOITURE_TERRASSE",
  "MENUISERIES",
  "VMC_DOUBLE_FLUX",
  "PAC_AIR_EAU",
  "PAC_GEOTHERMIQUE",
  "CHAUDIERE_BIOMASSE",
  "POELE_GRANULES",
  "POELE_BUCHES",
  "CHAUFFE_EAU_THERMODYNAMIQUE",
  "CHAUFFE_EAU_SOLAIRE",
  "DEPOSE_CUVE_FIOUL",
]);

/* ─── TVA réduite 5,5% ────────────────────────────────────────── */
export const TVA_NORMALE = 0.20;
export const TVA_REDUITE = 0.055;
/** Gestes éligibles à la TVA réduite 5,5% (locaux d'habitation achevés depuis > 2 ans, dont copropriétés). */
export const GESTES_TVA_REDUITE: ReadonlySet<GesteCode> = new Set([
  "ISOLATION_MURS_ITE",
  "ISOLATION_MURS_ITI",
  "ISOLATION_COMBLES",
  "ISOLATION_PLANCHER_BAS",
  "ISOLATION_TOITURE_TERRASSE",
  "MENUISERIES",
  "VMC_DOUBLE_FLUX",
  "VMC_SIMPLE_FLUX",
  "PAC_AIR_EAU",
  "PAC_GEOTHERMIQUE",
  "CHAUDIERE_BIOMASSE",
  "POELE_GRANULES",
  "POELE_BUCHES",
  "CHAUFFE_EAU_THERMODYNAMIQUE",
  "CHAUFFE_EAU_SOLAIRE",
  "DEPOSE_CUVE_FIOUL",
]);
