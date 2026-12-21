/**
 * Types — module aides financières rénovation énergétique (cible B2B).
 * Référence : CEE (fiches d'opérations standardisées), Éco-PTZ, TVA réduite.
 *
 * Kilowater est exclusivement B2B : aucune aide aux particuliers n'est
 * calculée ici (cf. CLAUDE.md §1).
 */

/** Codes des gestes de travaux subventionnés. */
export type GesteCode =
  | "ISOLATION_MURS_ITE"
  | "ISOLATION_MURS_ITI"
  | "ISOLATION_COMBLES"
  | "ISOLATION_PLANCHER_BAS"
  | "ISOLATION_TOITURE_TERRASSE"
  | "MENUISERIES"
  | "VMC_DOUBLE_FLUX"
  | "VMC_SIMPLE_FLUX"
  | "PAC_AIR_EAU"
  | "PAC_GEOTHERMIQUE"
  | "PAC_AIR_AIR"
  | "CHAUDIERE_BIOMASSE"
  | "POELE_GRANULES"
  | "POELE_BUCHES"
  | "CHAUFFE_EAU_THERMODYNAMIQUE"
  | "CHAUFFE_EAU_SOLAIRE"
  | "DEPOSE_CUVE_FIOUL"
  | "AUDIT_ENERGETIQUE";

/** Geste de travaux saisi pour une variante. */
export interface Geste {
  code: GesteCode;
  /** Quantité (m² isolés, nombre de menuiseries, etc.). */
  quantite: number;
  /** Coût HT du geste (€). */
  coutHT: number;
}

/** Détail d'une aide calculée. */
export interface AideLigne {
  type: "CEE" | "ECO_PTZ" | "TVA_REDUITE";
  /** Code geste lié (null pour aides globales type Eco-PTZ). */
  geste: GesteCode | null;
  libelle: string;
  /** Montant en €, positif (déduit du reste à charge). */
  montant: number;
  /** Détail méthodo (ex: "12 €/m² × 80 m²"). */
  base: string;
}

/** Synthèse aides pour une variante. */
export interface AidesResult {
  coutTravauxHT: number;
  coutTravauxTTC: number;
  totalAides: number;
  resteACharge: number;
  ecoPtzMax: number;
  lignes: AideLigne[];
}
