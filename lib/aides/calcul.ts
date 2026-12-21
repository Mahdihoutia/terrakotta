/**
 * Calcul des aides financières pour une variante de rénovation (cible B2B).
 *
 * Stratégie : économie de TVA réduite, puis CEE par geste, plafond Éco-PTZ
 * informatif, et agrégation. Aucune aide aux particuliers n'est calculée.
 */

import type { AideLigne, AidesResult, Geste, GesteCode } from "./types";
import {
  ECO_PTZ_BOUQUET_GLOBAL,
  ECO_PTZ_PLAFONDS,
  FORFAITS_CEE,
  GESTES_ECO_PTZ,
  GESTES_TVA_REDUITE,
  TVA_NORMALE,
  TVA_REDUITE,
  type ForfaitGeste,
} from "./baremes";

const LIBELLES_GESTES: Record<GesteCode, string> = {
  ISOLATION_MURS_ITE: "Isolation murs par l'extérieur",
  ISOLATION_MURS_ITI: "Isolation murs par l'intérieur",
  ISOLATION_COMBLES: "Isolation combles perdus",
  ISOLATION_PLANCHER_BAS: "Isolation plancher bas",
  ISOLATION_TOITURE_TERRASSE: "Isolation toiture-terrasse",
  MENUISERIES: "Remplacement menuiseries",
  VMC_DOUBLE_FLUX: "VMC double flux",
  VMC_SIMPLE_FLUX: "VMC simple flux",
  PAC_AIR_EAU: "Pompe à chaleur air/eau",
  PAC_GEOTHERMIQUE: "Pompe à chaleur géothermique",
  PAC_AIR_AIR: "Pompe à chaleur air/air",
  CHAUDIERE_BIOMASSE: "Chaudière biomasse",
  POELE_GRANULES: "Poêle à granulés",
  POELE_BUCHES: "Poêle à bûches",
  CHAUFFE_EAU_THERMODYNAMIQUE: "Chauffe-eau thermodynamique",
  CHAUFFE_EAU_SOLAIRE: "Chauffe-eau solaire",
  DEPOSE_CUVE_FIOUL: "Dépose cuve fioul",
  AUDIT_ENERGETIQUE: "Audit énergétique",
};

function appliquerForfait(
  forfait: ForfaitGeste,
  geste: Geste,
): { montant: number; base: string } {
  const tarifUnit = forfait.tarif;
  if (tarifUnit === 0) return { montant: 0, base: "Geste non éligible" };

  const quantiteEligible = forfait.plafondQuantite
    ? Math.min(geste.quantite, forfait.plafondQuantite)
    : geste.quantite;

  if (forfait.unite === "FORFAIT") {
    return {
      montant: tarifUnit,
      base: `Forfait ${tarifUnit.toLocaleString("fr-FR")} €`,
    };
  }

  const unite = forfait.unite === "M2" ? "m²" : "u.";
  const montant = tarifUnit * quantiteEligible;
  const plafondNote = forfait.plafondQuantite && geste.quantite > forfait.plafondQuantite
    ? ` (plafonné à ${forfait.plafondQuantite} ${unite})`
    : "";
  return {
    montant,
    base: `${tarifUnit} €/${unite} × ${quantiteEligible} ${unite}${plafondNote}`,
  };
}

/**
 * Calcule l'ensemble des aides applicables à une liste de gestes.
 */
export function calculerAides(gestes: Geste[]): AidesResult {
  const lignes: AideLigne[] = [];

  /* TVA ----------------------------------------------------------------- */
  let coutTravauxHT = 0;
  let coutTravauxTTC = 0;
  let economieTVA = 0;
  for (const g of gestes) {
    const tauxTva = GESTES_TVA_REDUITE.has(g.code) ? TVA_REDUITE : TVA_NORMALE;
    const tvaPayee = g.coutHT * tauxTva;
    const tvaSiNormale = g.coutHT * TVA_NORMALE;
    coutTravauxHT += g.coutHT;
    coutTravauxTTC += g.coutHT + tvaPayee;
    if (tauxTva < TVA_NORMALE) {
      economieTVA += tvaSiNormale - tvaPayee;
    }
  }
  if (economieTVA > 0) {
    lignes.push({
      type: "TVA_REDUITE",
      geste: null,
      libelle: "TVA réduite 5,5 %",
      montant: economieTVA,
      base: `Économie vs TVA 20 % sur gestes éligibles`,
    });
  }

  /* CEE par geste ----------------------------------------------------- */
  for (const g of gestes) {
    const forfait = FORFAITS_CEE[g.code];
    if (!forfait) continue;
    const { montant, base } = appliquerForfait(forfait, g);
    if (montant <= 0) continue;
    lignes.push({
      type: "CEE",
      geste: g.code,
      libelle: `CEE — ${LIBELLES_GESTES[g.code]}`,
      montant,
      base,
    });
  }

  /* Eco-PTZ — plafond informatif (prêt, pas une aide directe) ----------- */
  const nbActionsEligibles = gestes.filter((g) => GESTES_ECO_PTZ.has(g.code)).length;
  let ecoPtzMax = 0;
  if (nbActionsEligibles >= 3) ecoPtzMax = ECO_PTZ_PLAFONDS[3];
  else if (nbActionsEligibles >= 2) ecoPtzMax = ECO_PTZ_PLAFONDS[2];
  else if (nbActionsEligibles >= 1) ecoPtzMax = ECO_PTZ_PLAFONDS[1];

  /* Total + reste à charge --------------------------------------------- */
  const totalAides = lignes.reduce((s, l) => s + l.montant, 0);
  const resteACharge = Math.max(0, coutTravauxTTC - totalAides);

  return {
    coutTravauxHT,
    coutTravauxTTC,
    totalAides,
    resteACharge,
    ecoPtzMax,
    lignes,
  };
}

/**
 * Bonus rénovation globale (gain ≥ 35%) — alternative au cumul par geste.
 * À appeler en lieu et place de calculerAides quand une étude DPE prouve
 * un saut de classe + gain ≥ 35%.
 */
export const ECO_PTZ_RENOVATION_GLOBALE = ECO_PTZ_BOUQUET_GLOBAL;
