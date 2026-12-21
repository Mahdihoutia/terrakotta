/**
 * Agrégats du pilotage d'activité (page d'accueil du dashboard).
 * Fonctions pures, testées isolément ; le chargement est dans `pilotage.ts`.
 */

import { montantAide, type AideLite } from "./cockpit";
import { PHASES, phaseIndex, type ProjetPhase } from "./phases";

export interface AffairePilotage {
  id: string;
  titre: string;
  clientNom: string;
  statut: string;
  phase: ProjetPhase;
  budgetPrevu: number | null;
  devisSigneHT: number;
  aides: AideLite[];
  dateDebut: string | null;
  dateFin: string | null;
}

// ─── Pipeline par phase ─────────────────────────────────────────

export interface EtapePipeline {
  phase: ProjetPhase;
  label: string;
  nombre: number;
  /** Devis signé s'il existe, sinon budget prévu. */
  montant: number;
}

/** Valeur d'une affaire : devis signé, à défaut le budget prévu. */
export function valeurAffaire(a: Pick<AffairePilotage, "devisSigneHT" | "budgetPrevu">): number {
  return a.devisSigneHT > 0 ? a.devisSigneHT : (a.budgetPrevu ?? 0);
}

export function calculerPipeline(affaires: AffairePilotage[]): EtapePipeline[] {
  const actives = affaires.filter((a) => a.statut !== "ANNULE");
  return PHASES.map((p) => {
    const dansPhase = actives.filter((a) => a.phase === p.id);
    return {
      phase: p.id,
      label: p.court,
      nombre: dansPhase.length,
      montant: dansPhase.reduce((s, a) => s + valeurAffaire(a), 0),
    };
  });
}

// ─── Portefeuille CEE ───────────────────────────────────────────

export type EtapeCee = "ESTIME" | "ENGAGE" | "DEPOSE" | "VALIDE" | "VERSE";

export const ETAPES_CEE: { id: EtapeCee; label: string; aide: string }[] = [
  { id: "ESTIME", label: "Estimé", aide: "Aide chiffrée, offre pas encore signée" },
  { id: "ENGAGE", label: "Engagé", aide: "Offre signée, dossier non déposé" },
  { id: "DEPOSE", label: "Déposé", aide: "Déposé ou en instruction chez l'obligé" },
  { id: "VALIDE", label: "Validé", aide: "Accordé, prime pas encore versée" },
  { id: "VERSE", label: "Versé", aide: "Prime encaissée" },
];

export function etapeCee(statutAide: string, phase: ProjetPhase): EtapeCee | null {
  switch (statutAide) {
    case "REFUSE":
      return null;
    case "VERSE":
      return "VERSE";
    case "ACCORDE":
      return "VALIDE";
    case "DEPOSE":
    case "EN_INSTRUCTION":
      return "DEPOSE";
    default:
      return phaseIndex(phase) >= phaseIndex("OFFRE_SIGNEE") ? "ENGAGE" : "ESTIME";
  }
}

export interface PosteCee {
  etape: EtapeCee;
  label: string;
  aide: string;
  mwhc: number;
  montant: number;
  dossiers: number;
}

export function calculerPortefeuilleCee(affaires: AffairePilotage[]): PosteCee[] {
  const postes = new Map<EtapeCee, PosteCee>(
    ETAPES_CEE.map((e) => [e.id, { etape: e.id, label: e.label, aide: e.aide, mwhc: 0, montant: 0, dossiers: 0 }]),
  );
  for (const a of affaires) {
    if (a.statut === "ANNULE") continue;
    const comptees = new Set<EtapeCee>();
    for (const aide of a.aides) {
      if (aide.type !== "CEE" && aide.type !== "COUP_DE_POUCE") continue;
      const etape = etapeCee(aide.statut, a.phase);
      if (!etape) continue;
      const poste = postes.get(etape);
      if (!poste) continue;
      poste.mwhc += (aide.kwhCumac ?? 0) / 1000;
      poste.montant += montantAide(aide);
      if (!comptees.has(etape)) {
        poste.dossiers += 1;
        comptees.add(etape);
      }
    }
  }
  return ETAPES_CEE.map((e) => postes.get(e.id) as PosteCee);
}

// ─── Planning des chantiers ─────────────────────────────────────

export interface BarrePlanning {
  id: string;
  titre: string;
  clientNom: string;
  phase: ProjetPhase;
  debut: string;
  fin: string;
  /** Position et largeur en % de la fenêtre affichée. */
  gauche: number;
  largeur: number;
  /** Début ou fin hors de la fenêtre. */
  coupeAGauche: boolean;
  coupeADroite: boolean;
}

export interface Planning {
  debut: string;
  fin: string;
  mois: { label: string; gauche: number; largeur: number }[];
  aujourdhui: number;
  barres: BarrePlanning[];
  /** Affaires engagées sans dates de chantier. */
  sansDates: { id: string; titre: string; phase: ProjetPhase }[];
}

const MOIS = new Intl.DateTimeFormat("fr-FR", { month: "short" });

/**
 * Fenêtre de 6 mois (1 mois passé + 5 à venir) contenant les chantiers datés.
 * Les affaires à partir de « Offre signée » sans dates sont listées à part.
 */
export function calculerPlanning(affaires: AffairePilotage[], maintenant: Date, nbMois = 6): Planning {
  const debut = new Date(maintenant.getFullYear(), maintenant.getMonth() - 1, 1);
  const fin = new Date(debut.getFullYear(), debut.getMonth() + nbMois, 1);
  const total = fin.getTime() - debut.getTime();
  const pct = (d: Date) => ((d.getTime() - debut.getTime()) / total) * 100;

  const mois = Array.from({ length: nbMois }, (_, i) => {
    const m0 = new Date(debut.getFullYear(), debut.getMonth() + i, 1);
    const m1 = new Date(debut.getFullYear(), debut.getMonth() + i + 1, 1);
    return { label: MOIS.format(m0), gauche: pct(m0), largeur: pct(m1) - pct(m0) };
  });

  const barres: BarrePlanning[] = [];
  const sansDates: Planning["sansDates"] = [];
  for (const a of affaires) {
    if (a.statut === "ANNULE" || a.phase === "SOLDE") continue;
    if (!a.dateDebut && !a.dateFin) {
      if (phaseIndex(a.phase) >= phaseIndex("OFFRE_SIGNEE")) {
        sansDates.push({ id: a.id, titre: a.titre, phase: a.phase });
      }
      continue;
    }
    const d0 = new Date(a.dateDebut ?? a.dateFin ?? "");
    // Sans date de fin : barre d'un mois par défaut.
    const d1 = a.dateFin ? new Date(a.dateFin) : new Date(d0.getTime() + 30 * 86_400_000);
    if (d1 < debut || d0 > fin) continue;
    const g = Math.max(0, pct(d0));
    const dr = Math.min(100, pct(d1));
    barres.push({
      id: a.id,
      titre: a.titre,
      clientNom: a.clientNom,
      phase: a.phase,
      debut: d0.toISOString(),
      fin: d1.toISOString(),
      gauche: g,
      largeur: Math.max(1.5, dr - g),
      coupeAGauche: d0 < debut,
      coupeADroite: d1 > fin,
    });
  }
  barres.sort((x, y) => x.debut.localeCompare(y.debut));
  return {
    debut: debut.toISOString(),
    fin: fin.toISOString(),
    mois,
    aujourdhui: pct(maintenant),
    barres,
    sansDates,
  };
}
