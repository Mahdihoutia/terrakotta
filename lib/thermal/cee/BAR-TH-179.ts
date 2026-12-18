/**
 * BAR-TH-179 — Pompe(s) à chaleur collective(s) de type air/eau
 * (bâtiments résidentiels collectifs existants).
 *
 * Référence : fiche d'opération standardisée BAR-TH-179 vA81-2,
 * applicable aux opérations engagées à compter du 30/04/2026 et jusqu'au
 * 31/12/2030 (arrêté du 22 décembre 2014 modifié).
 *
 * Deux volets distincts :
 *
 *  1. **Étude préalable de dimensionnement** (exigée par la fiche, §3 a→j) :
 *     déperditions à Tbase, puissance PAC à Tbase / T° de départ, taux de
 *     couverture annuel, point de bivalence, bilan énergétique avant/après.
 *     → Méthode BIN (recommandée) : couverture calculée heure par heure
 *       sur les bins climatiques de la zone, PAC vs charge du bâtiment.
 *     → Méthode DJU : couverture saisie, bilan G × V × DJU.
 *
 *  2. **Volume CEE réglementaire** (§5 de la fiche) — toujours forfaitaire :
 *       kWh cumac = Forfait(classe ηs, usage, zone H) × N appartements × R
 *     avec R = ΣPrated PAC / P utile chaufferie après travaux si < 40 %,
 *     sinon R = 1. Si PAC de classes ηs différentes → forfait le plus faible.
 *
 * Le gain d'énergie calculé ne sert PAS au volume CEE (forfaitaire) : il
 * justifie techniquement l'opération dans la note.
 *
 * Module pur — pas de React, pas de DOM.
 */

import { type FicheCalculResult, type Result, ok, ko } from "../types";
import {
  FACTEUR_CO2_ELEC_CHAUFFAGE,
  PRIX_ELEC_KWH,
  U_MURS,
  U_TOITURE,
  U_VITRAGE,
  prixEnergie,
} from "../constants";
import { getZoneData } from "../zones";
import { zoneToHKey, rendementGenerateur, facteurCo2Lookup as facteurCo2 } from "./helpers";

/* ─── Référentiel réglementaire ──────────────────────────────── */

export const FICHE_179_META = {
  version: "vA81-2",
  dateApplication: "2026-04-30",
  finValidite: "2030-12-31",
  source:
    "https://www.ecologie.gouv.fr/sites/default/files/documents/BAR-TH-179%20vA81-2%20%C3%A0%20compter%20du%2030-04-2026.pdf",
  verifiedAt: "2026-12-16",
} as const;

/** Durée de vie conventionnelle (§4). */
export const DUREE_VIE_179 = 22;

/** Puissance thermique nominale max par PAC (§2). */
export const PRATED_MAX_KW = 400;

/** Seuil R : en dessous de 40 % de la chaufferie, R = ΣPpac / Pchaufferie. */
export const SEUIL_R = 0.4;

export type Usage179 = "CHAUFFAGE" | "CHAUFFAGE_ECS";
export type Application179 = "BT" | "MT_HT";

export interface ClasseEtas {
  id: string;
  label: string;
  min: number;
  max: number; // exclusif ; Infinity pour la dernière classe
}

export const CLASSES_ETAS: ClasseEtas[] = [
  { id: "C111", label: "111 % ≤ ηs < 126 %", min: 111, max: 126 },
  { id: "C126", label: "126 % ≤ ηs < 150 %", min: 126, max: 150 },
  { id: "C150", label: "150 % ≤ ηs < 175 %", min: 150, max: 175 },
  { id: "C175", label: "175 % ≤ ηs < 190 %", min: 175, max: 190 },
  { id: "C190", label: "ηs ≥ 190 %", min: 190, max: Infinity },
];

/** Forfaits kWh cumac par appartement (§5) — [classe][usage][zone]. */
export const FORFAITS_179: Record<string, Record<Usage179, Record<"H1" | "H2" | "H3", number>>> = {
  C111: { CHAUFFAGE: { H1: 100_000, H2: 84_000, H3: 60_000 }, CHAUFFAGE_ECS: { H1: 146_000, H2: 127_000, H3: 100_000 } },
  C126: { CHAUFFAGE: { H1: 107_000, H2: 89_000, H3: 64_000 }, CHAUFFAGE_ECS: { H1: 155_000, H2: 135_000, H3: 107_000 } },
  C150: { CHAUFFAGE: { H1: 112_000, H2: 93_000, H3: 67_000 }, CHAUFFAGE_ECS: { H1: 163_000, H2: 142_000, H3: 112_000 } },
  C175: { CHAUFFAGE: { H1: 115_000, H2: 96_000, H3: 69_000 }, CHAUFFAGE_ECS: { H1: 167_000, H2: 146_000, H3: 115_000 } },
  C190: { CHAUFFAGE: { H1: 117_000, H2: 97_000, H3: 70_000 }, CHAUFFAGE_ECS: { H1: 170_000, H2: 148_000, H3: 117_000 } },
};

/** Libellés d'émetteurs proposés dans le questionnaire. */
export const EMETTEURS_179 = [
  "Radiateurs haute température (régime ≥ 70/50 °C)",
  "Radiateurs moyenne température (régime 55/45 °C)",
  "Radiateurs dits « basse température » (régime 45/35 °C)",
  "Plancher chauffant",
  "Plafond ou mur chauffant",
  "Ventilo-convecteurs à eau",
  "Solution mixte (ex. radiateurs + plancher chauffant)",
] as const;

/**
 * Application réputée par la fiche (§3) :
 *  - plancher / plafond / mur chauffant, ventilo-convecteurs à eau → BT (ηs à 35 °C)
 *  - tous les autres émetteurs, y compris mixtes et radiateurs « BT » 45 °C → MT/HT (ηs à 55 °C)
 *  - PAC assurant aussi l'ECS (ou système ECS déporté) → MT/HT dans tous les cas
 */
export function applicationReputee(emetteurs: string | undefined, usage: Usage179): Application179 {
  if (usage === "CHAUFFAGE_ECS") return "MT_HT";
  const e = (emetteurs ?? "").toLowerCase();
  if (e.includes("mixte")) return "MT_HT";
  if (e.includes("plancher") || e.includes("plafond") || e.includes("mur chauffant") || e.includes("ventilo")) return "BT";
  return "MT_HT";
}

export function seuilEtas(app: Application179): number {
  return app === "BT" ? 126 : 111;
}

export function classeEtas(etas: number): ClasseEtas | null {
  if (!Number.isFinite(etas)) return null;
  return CLASSES_ETAS.find((c) => etas >= c.min && etas < c.max) ?? null;
}

/**
 * SCOP équivalent à partir de ηs (règlement UE 813/2013) :
 * ηs = SCOP / CC − 3 %  avec CC = 2,5  ⇒  SCOP = (ηs + 3) / 100 × 2,5.
 */
export function scopFromEtas(etasPct: number): number {
  return ((etasPct + 3) / 100) * 2.5;
}

/* ─── Inputs / outputs ───────────────────────────────────────── */

export interface Pac179 {
  marque?: string;
  reference?: string;
  /** Prated (kW) selon 813/2013, climat moyen, à l'application de la PAC. */
  prated: number;
  /** ηs (%) selon 813/2013, climat moyen, à l'application de la PAC. */
  etas: number;
  /** Puissance calorifique à Tbase du site et à la T° de départ (kW) — constructeur. */
  puissanceTbase?: number;
}

export type Methode179 = "BIN" | "DJU";

export type TypeAppoint179 =
  | "AUCUN"
  | "CHAUDIERE_CONSERVEE"
  | "CHAUDIERE_NEUVE"
  | "ELECTRIQUE";

export interface BarTh179Inputs {
  methode: Methode179;
  // Bâtiment
  surfaceChauffee: number;
  nbAppartementsChauffes: number;
  zoneClimatique: string;
  batimentPlusDeDeuxAns?: boolean;
  tempBase?: number;
  tempInterieure?: number;
  nbNiveaux?: number;
  hauteurSousPlafond?: number;
  volumeChauffe?: number;
  surfaceToiture?: number;
  surfaceMursExt?: number;
  tauxVitragePct?: number;
  isolationMurs?: string;
  isolationToiture?: string;
  typeVitrage?: string;
  tauxRenouvellementAir?: number;
  partApportsGratuitsPct?: number;
  /** Déperditions saisies (logiciel tiers, kW) — prioritaires sur le calcul simplifié. */
  deperditionsSaisies?: number;
  // Existant
  typeGenerateurExistant?: string;
  energieExistante?: string;
  rendementExistantPct?: number;
  emetteurs?: string;
  // Projet
  usage: Usage179;
  /** Application déclarée sur la facture / la note. Si absente : application réputée. */
  applicationDeclaree?: Application179;
  tempDepart?: number;
  pacs: Pac179[];
  /** Puissance utile totale de la chaufferie APRÈS travaux, PAC incluses, hors secours (kW). */
  puissanceChaufferieApres?: number;
  typeAppoint?: TypeAppoint179;
  rendementAppointPct?: number;
  /** Taux de couverture chauffage saisi (méthode DJU) en %. */
  tauxCouverturePct?: number;
  /** SCOP saisi (sinon dérivé de ηs). */
  scop?: number;
  // ECS
  besoinEcsMwh?: number;
  tauxCouvertureEcsPct?: number;
  copEcs?: number;
  coutInvestissement?: number;
}

export interface Issue179 {
  code: string;
  niveau: "bloquant" | "alerte" | "info";
  message: string;
}

export interface Cee179 {
  application: Application179;
  applicationReputee: Application179;
  seuilEtas: number;
  zoneH: "H1" | "H2" | "H3";
  usage: Usage179;
  classeRetenue: ClasseEtas | null;
  forfaitParAppartement: number;
  nbAppartements: number;
  pratedTotal: number;
  puissanceChaufferieApres: number;
  facteurR: number;
  cumacKWh: number;
  eligible: boolean;
}

export interface BarTh179Result extends FicheCalculResult {
  volumeChauffe: number;
  deperditionsParois: number;
  deperditionsVentilation: number;
  deperditionsTotales: number;
  deperditionsParM2: number;
  deperditionsParLogement: number;
  coeffG: number;
  tempBase: number;
  tempInterieure: number;
  puissancePacTbase: number;
  ratioDimensionnement: number;
  tauxCouverture: number;
  pointBivalence: number | null;
  scopRetenu: number;
  scopEffectif: number;
  besoinEcs: number;
  consoAvantChauffage: number;
  consoAvantEcs: number;
  energiePac: number;
  energieAppoint: number;
  cee: Cee179;
  issues: Issue179[];
}

/* ─── Helpers ────────────────────────────────────────────────── */

/** Variation de puissance calorifique d'une PAC air/eau avec T ext (≈ +2,5 %/K). */
const PENTE_PUISSANCE = 0.025;
/** Température de non-chauffage (logement, apports internes compris). */
const T_NON_CHAUFFAGE = 16;
/** Besoin ECS par défaut, bouclage inclus (MWh/an/logement). */
const BESOIN_ECS_DEFAUT_PAR_LOGEMENT = 2.0;

function rendementAppoint(v: BarTh179Inputs): number {
  if (v.rendementAppointPct && v.rendementAppointPct > 0) return v.rendementAppointPct / 100;
  switch (v.typeAppoint) {
    case "CHAUDIERE_NEUVE": return 0.95;
    case "ELECTRIQUE": return 1.0;
    case "CHAUDIERE_CONSERVEE":
    default: return rendementGenerateur(v.typeGenerateurExistant);
  }
}

function energieAppointLabel(v: BarTh179Inputs): string {
  if (v.typeAppoint === "ELECTRIQUE") return "Électricité (effet Joule)";
  return v.energieExistante ?? "Gaz naturel";
}

/** Puissance d'une PAC à T ext, à partir de sa puissance à Tbase (ou Prated à −10 °C). */
function puissancePacA(pac: Pac179, tExt: number, tBase: number): number {
  const ref = pac.puissanceTbase && pac.puissanceTbase > 0 ? pac.puissanceTbase : pac.prated;
  const tRef = pac.puissanceTbase && pac.puissanceTbase > 0 ? tBase : -10;
  return Math.max(0, ref * (1 + PENTE_PUISSANCE * (tExt - tRef)));
}

/* ─── Éligibilité (fiche §2 et §3) ───────────────────────────── */

export function checkEligibilite(v: BarTh179Inputs): Issue179[] {
  const issues: Issue179[] = [];
  const appReputee = applicationReputee(v.emetteurs, v.usage);
  const app = v.applicationDeclaree ?? appReputee;

  if (v.batimentPlusDeDeuxAns === false) {
    issues.push({ code: "BATIMENT_RECENT", niveau: "bloquant", message: "Le bâtiment doit être un résidentiel collectif existant depuis plus de 2 ans à la date d'engagement." });
  }
  if (!Number.isFinite(v.nbAppartementsChauffes) || v.nbAppartementsChauffes <= 0) {
    issues.push({ code: "N_APPARTEMENTS", niveau: "bloquant", message: "Renseigner le nombre d'appartements dont les émetteurs sont alimentés par la (les) PAC." });
  }
  if (v.pacs.length === 0) {
    issues.push({ code: "PAC_ABSENTE", niveau: "bloquant", message: "Aucune PAC renseignée." });
  }
  v.pacs.forEach((p, i) => {
    const n = v.pacs.length > 1 ? ` n°${i + 1}` : "";
    if (!(p.prated > 0)) {
      issues.push({ code: "PRATED", niveau: "bloquant", message: `PAC${n} : puissance thermique nominale (Prated) manquante.` });
    } else if (p.prated > PRATED_MAX_KW) {
      issues.push({ code: "PRATED_MAX", niveau: "bloquant", message: `PAC${n} : Prated ${p.prated} kW > ${PRATED_MAX_KW} kW — hors champ de la fiche.` });
    }
    if (!(p.etas > 0)) {
      issues.push({ code: "ETAS", niveau: "bloquant", message: `PAC${n} : efficacité énergétique saisonnière (ηs) manquante.` });
    } else if (p.etas < seuilEtas(app)) {
      issues.push({
        code: "ETAS_SEUIL",
        niveau: "bloquant",
        message: `PAC${n} : ηs ${p.etas} % < ${seuilEtas(app)} % exigé en application ${app === "BT" ? "basse température (ηs à 35 °C)" : "moyenne/haute température (ηs à 55 °C)"}.`,
      });
    }
  });
  if (v.applicationDeclaree === "BT" && appReputee === "MT_HT") {
    issues.push({
      code: "APPLICATION",
      niveau: "bloquant",
      message:
        v.usage === "CHAUFFAGE_ECS"
          ? "Une PAC assurant aussi l'ECS est réputée d'application moyenne/haute température : retenir l'ηs à 55 °C."
          : "Avec ces émetteurs (radiateurs, y compris « BT » 45 °C, ou solution mixte), la PAC est réputée d'application moyenne/haute température : retenir l'ηs à 55 °C.",
    });
  }
  if (v.tempDepart && v.tempDepart > 65) {
    issues.push({ code: "T_DEPART", niveau: "alerte", message: `Température de départ ${v.tempDepart} °C élevée pour une PAC air/eau : vérifier la plage de fonctionnement constructeur et l'appoint.` });
  }
  if (app === "BT" && v.tempDepart && v.tempDepart > 40) {
    issues.push({ code: "T_DEPART_BT", niveau: "alerte", message: `Application basse température déclarée avec un départ à ${v.tempDepart} °C : incohérence à justifier.` });
  }
  const classes = new Set(v.pacs.map((p) => classeEtas(p.etas)?.id).filter(Boolean));
  if (classes.size > 1) {
    issues.push({ code: "PAC_DIFFERENTES", niveau: "info", message: "PAC de classes ηs différentes : le forfait retenu est celui de la PAC ayant le montant le plus faible (§5)." });
  }
  return issues;
}

/* ─── CEE forfaitaire (§5) ───────────────────────────────────── */

export function calculerCee(v: BarTh179Inputs, issues: Issue179[] = checkEligibilite(v)): Cee179 {
  const appReputee = applicationReputee(v.emetteurs, v.usage);
  const application = v.applicationDeclaree ?? appReputee;
  const zoneH = zoneToHKey(v.zoneClimatique);
  const pacsValides = v.pacs.filter((p) => p.prated > 0 && p.etas > 0);

  // Forfait le plus faible parmi les PAC installées
  let classeRetenue: ClasseEtas | null = null;
  let forfait = 0;
  for (const p of pacsValides) {
    const c = classeEtas(p.etas);
    if (!c) { classeRetenue = null; forfait = 0; break; }
    const f = FORFAITS_179[c.id][v.usage][zoneH];
    if (classeRetenue === null || f < forfait) { classeRetenue = c; forfait = f; }
  }

  const pratedTotal = pacsValides.reduce((s, p) => s + p.prated, 0);
  const pChaufferie =
    v.puissanceChaufferieApres && v.puissanceChaufferieApres > 0
      ? Math.max(v.puissanceChaufferieApres, pratedTotal)
      : pratedTotal;
  const ratio = pChaufferie > 0 ? pratedTotal / pChaufferie : 1;
  const facteurR = ratio < SEUIL_R ? ratio : 1;

  const N = Number.isFinite(v.nbAppartementsChauffes) ? Math.max(0, Math.floor(v.nbAppartementsChauffes)) : 0;
  const eligible = !issues.some((i) => i.niveau === "bloquant") && forfait > 0 && N > 0;
  const cumacKWh = eligible ? forfait * N * facteurR : 0;

  return {
    application,
    applicationReputee: appReputee,
    seuilEtas: seuilEtas(application),
    zoneH,
    usage: v.usage,
    classeRetenue,
    forfaitParAppartement: forfait,
    nbAppartements: N,
    pratedTotal,
    puissanceChaufferieApres: pChaufferie,
    facteurR,
    cumacKWh,
    eligible,
  };
}

/* ─── Étude de dimensionnement + bilan ───────────────────────── */

export function calculer(v: BarTh179Inputs): Result<BarTh179Result> {
  const missing: string[] = [];
  if (!Number.isFinite(v.surfaceChauffee) || v.surfaceChauffee <= 0) missing.push("surface_chauffee");
  const zoneData = getZoneData(v.zoneClimatique);
  if (!zoneData) missing.push("zone_climatique");
  const pacs = v.pacs.filter((p) => p.prated > 0);
  if (pacs.length === 0) missing.push("prated_1");
  if (missing.length > 0 || !zoneData) return ko(missing);

  const tBase = v.tempBase ?? zoneData.tBase;
  const tInt = v.tempInterieure ?? 19;
  const deltaT = tInt - tBase;
  if (deltaT <= 0) return ko(["delta_t_invalide"]);

  /* 1. Déperditions à Tbase (méthode simplifiée NF EN 12831) */
  const nbNiveaux = v.nbNiveaux && v.nbNiveaux > 0 ? v.nbNiveaux : 4;
  const hsp = v.hauteurSousPlafond && v.hauteurSousPlafond > 0 ? v.hauteurSousPlafond : 2.5;
  const volumeChauffe = v.volumeChauffe && v.volumeChauffe > 0 ? v.volumeChauffe : v.surfaceChauffee * hsp;
  const emprise = v.surfaceChauffee / nbNiveaux;
  const surfaceToiture = v.surfaceToiture ?? emprise;
  const surfacePlancher = emprise;
  const perimetre = Math.sqrt(emprise) * 4;
  const surfaceMursExt = v.surfaceMursExt ?? perimetre * hsp * nbNiveaux;
  const tauxVitrage = (v.tauxVitragePct ?? 20) / 100;
  const surfaceVitree = surfaceMursExt * tauxVitrage;
  const surfaceMursOpaques = surfaceMursExt - surfaceVitree;

  const uMur = U_MURS[v.isolationMurs ?? "Inconnu"] ?? 1.5;
  const uToiture = U_TOITURE[v.isolationToiture ?? "Inconnu"] ?? 1.5;
  const uVitrage = U_VITRAGE[v.typeVitrage ?? "Mixte"] ?? 2.5;
  const uPlancher = 0.8;

  const depMurs = surfaceMursOpaques * uMur * deltaT;
  const depToiture = surfaceToiture * uToiture * deltaT;
  const depVitrage = surfaceVitree * uVitrage * deltaT;
  const depPlancher = surfacePlancher * uPlancher * deltaT * 0.6;
  const deperditionsParoisCalc = (depMurs + depToiture + depVitrage + depPlancher) / 1000;
  const tauxRenouv = v.tauxRenouvellementAir ?? 0.5;
  const depVentilationCalc = (0.34 * tauxRenouv * volumeChauffe * deltaT) / 1000;
  const deperditionsCalc = (deperditionsParoisCalc + depVentilationCalc) * 1.15;

  const saisies = v.deperditionsSaisies && v.deperditionsSaisies > 0 ? v.deperditionsSaisies : null;
  const deperditionsTotales = saisies ?? deperditionsCalc;
  const echelle = saisies ? saisies / deperditionsCalc : 1;
  const deperditionsParois = deperditionsParoisCalc * 1.15 * echelle;
  const deperditionsVentilation = depVentilationCalc * 1.15 * echelle;
  const coeffG = (deperditionsTotales * 1000) / (volumeChauffe * deltaT);
  const deperditionsParM2 = (deperditionsTotales * 1000) / v.surfaceChauffee;
  const N = Math.max(0, Math.floor(v.nbAppartementsChauffes || 0));
  const deperditionsParLogement = N > 0 ? deperditionsTotales / N : 0;

  /* 2. Besoins annuels */
  const partApports = Math.max(0, Math.min(0.35, (v.partApportsGratuitsPct ?? 15) / 100));
  const besoinBrut = (coeffG * volumeChauffe * zoneData.dju * 24) / 1e6;
  const besoinChauffage = besoinBrut * (1 - partApports);
  const besoinEcs =
    v.usage === "CHAUFFAGE_ECS"
      ? v.besoinEcsMwh && v.besoinEcsMwh > 0
        ? v.besoinEcsMwh
        : N * BESOIN_ECS_DEFAUT_PAR_LOGEMENT
      : 0;

  /* 3. Puissance PAC à Tbase et dimensionnement */
  const puissancePacTbase = pacs.reduce((s, p) => s + puissancePacA(p, tBase, tBase), 0);
  const ratioDimensionnement = deperditionsTotales > 0 ? puissancePacTbase / deperditionsTotales : 0;

  // SCOP : saisi, sinon dérivé de la plus faible ηs déclarée
  const etasMin = Math.min(...pacs.map((p) => (p.etas > 0 ? p.etas : Infinity)));
  const scopRetenu = v.scop && v.scop > 0 ? v.scop : Number.isFinite(etasMin) ? scopFromEtas(etasMin) : 3;

  /* 4. Couverture & SCOP effectif */
  const lignes: string[] = [];
  let tauxCouverture: number;
  let scopEffectif = scopRetenu;
  let pointBivalence: number | null = null;

  // Charge du bâtiment à T ext : conception (sans apports) et effective (apports déduits).
  // Le ratio de dimensionnement se lit sur la charge de conception ; la couverture
  // et le point de bivalence sur la charge effective, pour rester cohérents entre eux.
  const chargeA = (t: number) => (deperditionsTotales * Math.max(0, tInt - t)) / deltaT;
  const chargeEffA = (t: number) => chargeA(t) * (1 - partApports);
  const pacA = (t: number) => pacs.reduce((s, p) => s + puissancePacA(p, t, tBase), 0);
  // Point de bivalence : T ext où P_PAC(T) = charge effective(T)
  if (pacA(tBase) < chargeEffA(tBase)) {
    for (let t = tBase; t <= T_NON_CHAUFFAGE; t += 0.5) {
      if (pacA(t) >= chargeEffA(t)) { pointBivalence = t; break; }
    }
  }

  if (v.methode === "BIN") {
    let eTot = 0;
    let ePac = 0;
    let copPondere = 0;
    for (const bin of zoneData.bins) {
      if (bin.tExt >= T_NON_CHAUFFAGE) continue;
      const charge = chargeEffA(bin.tExt);
      const pac = Math.min(pacA(bin.tExt), charge);
      const correction = 1 - Math.max(0, 7 - bin.tExt) * 0.022;
      const cop = scopRetenu * Math.max(0.4, correction);
      eTot += charge * bin.heures;
      ePac += pac * bin.heures;
      copPondere += cop * pac * bin.heures;
      lignes.push(
        `  ${String(bin.tExt).padStart(3)} °C · ${String(bin.heures).padStart(4)} h · charge ${charge.toFixed(0)} kW · PAC ${pac.toFixed(0)} kW · COP ${cop.toFixed(2)}`,
      );
    }
    tauxCouverture = eTot > 0 ? ePac / eTot : 0;
    scopEffectif = ePac > 0 ? copPondere / ePac : scopRetenu;
  } else {
    tauxCouverture = Math.max(0, Math.min(1, (v.tauxCouverturePct ?? 90) / 100));
  }

  /* 5. Bilan énergétique */
  const rendExistant =
    v.rendementExistantPct && v.rendementExistantPct > 0 ? v.rendementExistantPct / 100 : rendementGenerateur(v.typeGenerateurExistant);
  const rendApp = rendementAppoint(v);
  const consoAvantChauffage = besoinChauffage / rendExistant;
  const consoAvantEcs = besoinEcs / rendExistant;
  const consoAvant = consoAvantChauffage + consoAvantEcs;

  const energiePacChauffage = besoinChauffage * tauxCouverture;
  const energieAppointChauffage = besoinChauffage - energiePacChauffage;
  const tauxEcs = Math.max(0, Math.min(1, (v.tauxCouvertureEcsPct ?? 80) / 100));
  const copEcs = v.copEcs && v.copEcs > 0 ? v.copEcs : Math.max(1.5, scopEffectif * 0.75);
  const energiePacEcs = besoinEcs * tauxEcs;
  const energieAppointEcs = besoinEcs - energiePacEcs;

  const consoElecPac = energiePacChauffage / scopEffectif + energiePacEcs / copEcs;
  const consoAppoint = (energieAppointChauffage + energieAppointEcs) / rendApp;
  const consoApres = consoElecPac + consoAppoint;

  const gainMwh = consoAvant - consoApres;
  const gainPct = consoAvant > 0 ? (gainMwh / consoAvant) * 100 : 0;

  const energie = v.energieExistante ?? "Gaz naturel";
  const energieApp = energieAppointLabel(v);
  const reductionCo2 =
    consoAvant * facteurCo2(energie) -
    (consoElecPac * FACTEUR_CO2_ELEC_CHAUFFAGE + consoAppoint * facteurCo2(energieApp));
  const coutAvant = consoAvant * 1000 * prixEnergie(energie);
  const coutApres = consoElecPac * 1000 * PRIX_ELEC_KWH + consoAppoint * 1000 * prixEnergie(energieApp);
  const economiEuros = coutAvant - coutApres;
  const coutInvest = v.coutInvestissement ?? 0;
  const dureeRetour = coutInvest > 0 && economiEuros > 0 ? coutInvest / economiEuros : null;

  /* 6. Contrôles dimensionnement + CEE */
  const issues = checkEligibilite(v);
  if (ratioDimensionnement > 1.3) {
    issues.push({ code: "SURDIMENSIONNEMENT", niveau: "alerte", message: `Puissance PAC à Tbase = ${(ratioDimensionnement * 100).toFixed(0)} % des déperditions : surdimensionnement (cycles courts, surcoût). Viser 70–110 % avec appoint.` });
  }
  if (tauxCouverture < 0.6) {
    issues.push({ code: "COUVERTURE_FAIBLE", niveau: "alerte", message: `Taux de couverture annuel ${(tauxCouverture * 100).toFixed(0)} % : la PAC ne couvre qu'une faible part des besoins — vérifier la cohérence avec le volume CEE (facteur R).` });
  }
  if (ratioDimensionnement < 1 && (!v.typeAppoint || v.typeAppoint === "AUCUN")) {
    issues.push({ code: "APPOINT_MANQUANT", niveau: "alerte", message: "La PAC ne couvre pas les déperditions à Tbase et aucun appoint n'est prévu : risque d'inconfort par grand froid." });
  }
  const cee = calculerCee(v, issues);
  if (cee.facteurR < 1) {
    issues.push({ code: "FACTEUR_R", niveau: "info", message: `ΣPrated PAC = ${(cee.facteurR * 100).toFixed(0)} % de la chaufferie après travaux (< 40 %) : volume CEE minoré par R = ${cee.facteurR.toFixed(2)}.` });
  }

  /* 7. Note de calcul rédigée */
  const pct = (x: number) => `${(x * 100).toFixed(1)} %`;
  const detailMethode = [
    `ÉTUDE PRÉALABLE DE DIMENSIONNEMENT — BAR-TH-179 (${FICHE_179_META.version})`,
    `Méthode : ${v.methode === "BIN" ? "bins climatiques (couverture heure par heure PAC / charge)" : "G × V × DJU (taux de couverture saisi)"} — Zone ${v.zoneClimatique}`,
    `T° de base ${tBase} °C · T° intérieure de consigne ${tInt} °C · ΔT = ${deltaT} K · DJU ${zoneData.dju}`,
    v.tempDepart ? `T° de départ réseau d'émetteurs : ${v.tempDepart} °C` : "",
    "",
    `1. Déperditions à Tbase${saisies ? " (valeur saisie — logiciel tiers)" : " (méthode simplifiée, ponts thermiques +15 %)"}`,
    saisies ? "" : `  Murs ${surfaceMursOpaques.toFixed(0)} m² × U ${uMur} · Toiture ${surfaceToiture.toFixed(0)} m² × U ${uToiture} · Vitrages ${surfaceVitree.toFixed(0)} m² × U ${uVitrage} · Plancher bas ${surfacePlancher.toFixed(0)} m²`,
    `  Parois ${deperditionsParois.toFixed(1)} kW + ventilation ${deperditionsVentilation.toFixed(1)} kW (${tauxRenouv} vol/h × ${volumeChauffe.toFixed(0)} m³)`,
    `  Total : ${deperditionsTotales.toFixed(1)} kW · ${deperditionsParM2.toFixed(0)} W/m² · G = ${coeffG.toFixed(2)} W/m³·K${N > 0 ? ` · ${deperditionsParLogement.toFixed(1)} kW/logement` : ""}`,
    "",
    `2. Besoins annuels`,
    `  Chauffage : G × V × DJU × 24 / 10⁶ × (1 − ${(partApports * 100).toFixed(0)} % apports) = ${besoinChauffage.toFixed(1)} MWh/an`,
    v.usage === "CHAUFFAGE_ECS" ? `  ECS (bouclage inclus) : ${besoinEcs.toFixed(1)} MWh/an` : "",
    "",
    `3. Dimensionnement PAC (${pacs.length} unité${pacs.length > 1 ? "s" : ""})`,
    ...pacs.map((p, i) => `  PAC ${i + 1}${p.marque ? ` — ${p.marque} ${p.reference ?? ""}` : ""} : Prated ${p.prated} kW · ηs ${p.etas || "—"} % · P à Tbase ${puissancePacA(p, tBase, tBase).toFixed(1)} kW${p.puissanceTbase ? " (constructeur)" : " (estimée)"}`),
    `  Puissance PAC à Tbase : ${puissancePacTbase.toFixed(1)} kW = ${pct(ratioDimensionnement)} des déperditions`,
    pointBivalence !== null ? `  Point de bivalence : ${pointBivalence.toFixed(1)} °C — appoint en dessous` : `  PAC monovalente jusqu'à Tbase`,
    "",
    `4. Taux de couverture annuel de chauffage`,
    ...(v.methode === "BIN" ? lignes : []),
    `  Taux de couverture PAC : ${pct(tauxCouverture)} · SCOP ${v.methode === "BIN" ? "effectif pondéré" : "retenu"} ${scopEffectif.toFixed(2)}${v.scop ? "" : ` (dérivé de ηs ${etasMin} %)`}`,
    "",
    `5. Bilan énergétique (énergie finale)`,
    `  AVANT : ${(besoinChauffage + besoinEcs).toFixed(1)} MWh / η ${rendExistant.toFixed(2)} = ${consoAvant.toFixed(1)} MWh/an`,
    `  APRÈS : PAC ${consoElecPac.toFixed(1)} MWh élec + appoint ${consoAppoint.toFixed(1)} MWh (η ${rendApp.toFixed(2)}) = ${consoApres.toFixed(1)} MWh/an`,
    `  Gain : ${gainMwh.toFixed(1)} MWh/an (${gainPct.toFixed(1)} %) · ${Math.round(economiEuros).toLocaleString("fr-FR")} €/an · ${reductionCo2.toFixed(1)} tCO₂e/an`,
    "",
    `6. Volume CEE (forfait §5 de la fiche)`,
    `  Application ${cee.application === "BT" ? "basse température" : "moyenne/haute température"} · usage ${v.usage === "CHAUFFAGE" ? "chauffage" : "chauffage + ECS"} · zone ${cee.zoneH}`,
    `  Classe ηs retenue : ${cee.classeRetenue?.label ?? "—"} → ${cee.forfaitParAppartement.toLocaleString("fr-FR")} kWh cumac/appartement`,
    `  R = ${cee.facteurR.toFixed(2)} (ΣPrated ${cee.pratedTotal.toFixed(0)} kW / chaufferie ${cee.puissanceChaufferieApres.toFixed(0)} kW)`,
    `  Volume = ${cee.forfaitParAppartement.toLocaleString("fr-FR")} × ${cee.nbAppartements} × ${cee.facteurR.toFixed(2)} = ${Math.round(cee.cumacKWh).toLocaleString("fr-FR")} kWh cumac${cee.eligible ? "" : " (opération non éligible en l'état)"}`,
  ]
    .filter((l) => l !== "")
    .join("\n");

  return ok({
    besoinChauffage,
    consoAvant,
    consoApres,
    gainMwh,
    gainPct,
    reductionCo2,
    economiEuros,
    dureeRetour,
    cumacKWh: cee.cumacKWh,
    detailMethode,
    volumeChauffe,
    deperditionsParois,
    deperditionsVentilation,
    deperditionsTotales,
    deperditionsParM2,
    deperditionsParLogement,
    coeffG,
    tempBase: tBase,
    tempInterieure: tInt,
    puissancePacTbase,
    ratioDimensionnement,
    tauxCouverture,
    pointBivalence,
    scopRetenu,
    scopEffectif,
    besoinEcs,
    consoAvantChauffage,
    consoAvantEcs,
    energiePac: energiePacChauffage + energiePacEcs,
    energieAppoint: energieAppointChauffage + energieAppointEcs,
    cee,
    issues,
  });
}
