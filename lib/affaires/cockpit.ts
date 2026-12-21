/**
 * Calculs du cockpit d'affaire : prochaine action, alertes et finances.
 * Fonctions pures, sans accès base, pour être testées isolément.
 */

import { phaseDef, phaseIndex, type ProjetPhase } from "./phases";
import { pieceFournie, REGLES_DATES, type PieceEtat } from "./pieces";

export type NiveauAlerte = "danger" | "warning" | "info";

export interface Alerte {
  code: string;
  niveau: NiveauAlerte;
  message: string;
}

export interface JalonLite {
  id: string;
  titre: string;
  echeance: string;
  fait: boolean;
  phase: ProjetPhase | null;
}

export interface IntervenantLite {
  role: string;
}

const JOUR_MS = 86_400_000;

export function joursDepuis(dateIso: string | Date, maintenant: Date): number {
  const d = typeof dateIso === "string" ? new Date(dateIso) : dateIso;
  return Math.max(0, Math.floor((maintenant.getTime() - d.getTime()) / JOUR_MS));
}

/** Prochaine action = jalon non fait le plus proche (en retard compris). */
export function prochaineAction(jalons: JalonLite[]): JalonLite | null {
  const ouverts = jalons
    .filter((j) => !j.fait)
    .sort((a, b) => a.echeance.localeCompare(b.echeance));
  return ouverts[0] ?? null;
}

export interface AlertesInput {
  phase: ProjetPhase;
  phaseDepuis: string;
  statut: string;
  jalons: JalonLite[];
  pieces: PieceEtat[];
  intervenants: IntervenantLite[];
  maintenant: Date;
}

export function calculerAlertes(input: AlertesInput): Alerte[] {
  const { phase, statut, maintenant } = input;
  const alertes: Alerte[] = [];
  if (statut === "ANNULE") return alertes;
  const rang = phaseIndex(phase);

  // 1. Ordre des dates (contrôlé à tout moment : une incohérence fait rejeter le dossier)
  const dates = new Map(
    input.pieces
      .filter((p) => p.dateDocument && pieceFournie(p.statut))
      .map((p) => [p.code, p.dateDocument as string]),
  );
  for (const r of REGLES_DATES) {
    const a = dates.get(r.avant);
    const b = dates.get(r.apres);
    if (a && b && a.slice(0, 10) > b.slice(0, 10)) {
      alertes.push({ code: `DATES_${r.avant}_${r.apres}`, niveau: "danger", message: r.message });
    }
  }

  // 2. Jalons en retard
  const aujourdHui = maintenant.toISOString().slice(0, 10);
  const enRetard = input.jalons.filter((j) => !j.fait && j.echeance.slice(0, 10) < aujourdHui);
  if (enRetard.length > 0) {
    alertes.push({
      code: "JALONS_RETARD",
      niveau: "danger",
      message:
        enRetard.length === 1
          ? `Jalon en retard : ${enRetard[0].titre}`
          : `${enRetard.length} jalons en retard`,
    });
  }

  // 3. Pièces attendues à ce stade et non fournies
  const manquantes = input.pieces.filter(
    (p) => p.statut === "A_FOURNIR" && phaseIndex(p.phaseRequise) <= rang,
  );
  if (manquantes.length > 0) {
    alertes.push({
      code: "PIECES_MANQUANTES",
      niveau: "warning",
      message:
        manquantes.length === 1
          ? `Pièce manquante : ${manquantes[0].libelle}`
          : `${manquantes.length} pièces attendues à ce stade ne sont pas fournies`,
    });
  }

  if (phase !== "SOLDE" && statut !== "EN_PAUSE" && statut !== "TERMINE") {
    // 4. Affaire bloquée dans sa phase
    const jours = joursDepuis(input.phaseDepuis, maintenant);
    const def = phaseDef(phase);
    if (jours > def.seuilJours) {
      alertes.push({
        code: "PHASE_LONGUE",
        niveau: "warning",
        message: `${jours} jours en « ${def.label} » (repère : ${def.seuilJours} j)`,
      });
    }

    // 5. Pas de prochaine action planifiée
    if (!input.jalons.some((j) => !j.fait)) {
      alertes.push({
        code: "SANS_ACTION",
        niveau: "info",
        message: "Aucune prochaine action planifiée",
      });
    }

    // 6. Intervenants clés à partir de l'offre
    if (rang >= phaseIndex("OFFRE_SIGNEE")) {
      const roles = new Set(input.intervenants.map((i) => i.role));
      if (!roles.has("INSTALLATEUR")) {
        alertes.push({ code: "SANS_INSTALLATEUR", niveau: "info", message: "Installateur RGE non renseigné" });
      }
      if (!roles.has("OBLIGE")) {
        alertes.push({ code: "SANS_OBLIGE", niveau: "info", message: "Obligé (acheteur des CEE) non renseigné" });
      }
    }
  }

  const ordre: Record<NiveauAlerte, number> = { danger: 0, warning: 1, info: 2 };
  return alertes.sort((a, b) => ordre[a.niveau] - ordre[b.niveau]);
}

// ─── Finances ───────────────────────────────────────────────────

export interface DevisLite {
  statut: string;
  montantHT: number;
}

export interface FactureLite {
  statut: string;
  montantHT: number;
}

export interface AideLite {
  type: string;
  statut: string;
  montant: number | null;
  kwhCumac: number | null;
  prixUnitaire: number | null;
}

export interface Finances {
  budgetPrevu: number | null;
  devisSigneHT: number;
  factureHT: number;
  encaisseHT: number;
  volumeCeeMWhc: number;
  primeEstimee: number;
  primeVersee: number;
}

/** Montant d'une aide : saisi, sinon volume (kWh cumac) × prix (€/MWh cumac). */
export function montantAide(a: AideLite): number {
  if (a.montant != null) return a.montant;
  if (a.kwhCumac != null && a.prixUnitaire != null) return (a.kwhCumac / 1000) * a.prixUnitaire;
  return 0;
}

export function calculerFinances(input: {
  budgetPrevu: number | null;
  devis: DevisLite[];
  factures: FactureLite[];
  aides: AideLite[];
}): Finances {
  const devisSigneHT = input.devis
    .filter((d) => d.statut === "ACCEPTE")
    .reduce((s, d) => s + d.montantHT, 0);
  const facturesActives = input.factures.filter(
    (f) => f.statut !== "BROUILLON" && f.statut !== "ANNULEE",
  );
  const factureHT = facturesActives.reduce((s, f) => s + f.montantHT, 0);
  const encaisseHT = facturesActives
    .filter((f) => f.statut === "PAYEE")
    .reduce((s, f) => s + f.montantHT, 0);
  const cee = input.aides.filter((a) => a.type === "CEE" || a.type === "COUP_DE_POUCE");
  const ceeActives = cee.filter((a) => a.statut !== "REFUSE");
  return {
    budgetPrevu: input.budgetPrevu,
    devisSigneHT,
    factureHT,
    encaisseHT,
    volumeCeeMWhc: ceeActives.reduce((s, a) => s + (a.kwhCumac ?? 0), 0) / 1000,
    primeEstimee: ceeActives.reduce((s, a) => s + montantAide(a), 0),
    primeVersee: cee.filter((a) => a.statut === "VERSE").reduce((s, a) => s + montantAide(a), 0),
  };
}
