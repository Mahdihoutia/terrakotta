/**
 * Phases métier d'une affaire (dossier CEE / chantier).
 *
 * Le `statut` historique du projet (en attente, en cours, en pause, terminé,
 * annulé) reste l'état « actif ou non » ; la phase dit où en est le dossier.
 */

export type ProjetPhase =
  | "QUALIFICATION"
  | "VISITE"
  | "ETUDE"
  | "OFFRE_SIGNEE"
  | "TRAVAUX"
  | "RECEPTION"
  | "DOSSIER_CEE"
  | "SOLDE";

export interface JalonModele {
  titre: string;
  /** Échéance proposée, en jours après l'entrée dans la phase. */
  delaiJours: number;
}

export interface PhaseDef {
  id: ProjetPhase;
  label: string;
  /** Libellé court pour la barre de phases. */
  court: string;
  description: string;
  /** Au-delà, l'affaire est signalée comme « bloquée » dans la phase. */
  seuilJours: number;
  jalons: JalonModele[];
}

export const PHASES: readonly PhaseDef[] = [
  {
    id: "QUALIFICATION",
    label: "Qualification",
    court: "Qualifié",
    description: "Besoin identifié, éligibilité CEE à confirmer.",
    seuilJours: 21,
    jalons: [
      { titre: "Premier échange avec le décideur", delaiJours: 3 },
      { titre: "Planifier la visite technique", delaiJours: 7 },
    ],
  },
  {
    id: "VISITE",
    label: "Visite technique",
    court: "Visite",
    description: "Relevés sur site, photos, chaufferie et émetteurs existants.",
    seuilJours: 14,
    jalons: [
      { titre: "Visite technique sur site", delaiJours: 7 },
      { titre: "Rapport de visite rédigé", delaiJours: 10 },
    ],
  },
  {
    id: "ETUDE",
    label: "Étude et dimensionnement",
    court: "Étude",
    description: "Note de dimensionnement, scénarios, chiffrage du volume CEE.",
    seuilJours: 21,
    jalons: [
      { titre: "Note de dimensionnement signée", delaiJours: 10 },
      { titre: "Consultation des installateurs RGE", delaiJours: 14 },
    ],
  },
  {
    id: "OFFRE_SIGNEE",
    label: "Offre signée",
    court: "Offre signée",
    description: "Offre CEE de l'obligé puis devis signés — l'engagement est daté.",
    seuilJours: 30,
    jalons: [
      { titre: "Offre CEE (cadre de contribution) signée", delaiJours: 7 },
      { titre: "Devis signé par le bénéficiaire", delaiJours: 14 },
      { titre: "Planning de chantier validé", delaiJours: 21 },
    ],
  },
  {
    id: "TRAVAUX",
    label: "Travaux",
    court: "Travaux",
    description: "Chantier en cours, réunions de suivi avec l'installateur.",
    seuilJours: 60,
    jalons: [
      { titre: "Réunion de démarrage de chantier", delaiJours: 3 },
      { titre: "Réunion de chantier intermédiaire", delaiJours: 21 },
    ],
  },
  {
    id: "RECEPTION",
    label: "Réception",
    court: "Réception",
    description: "PV de réception, facture et photos après travaux.",
    seuilJours: 14,
    jalons: [
      { titre: "Réception des travaux (PV signé)", delaiJours: 3 },
      { titre: "Facture de travaux reçue", delaiJours: 10 },
    ],
  },
  {
    id: "DOSSIER_CEE",
    label: "Dossier CEE",
    court: "Dossier CEE",
    description: "Attestation sur l'honneur, dépôt et suivi chez l'obligé.",
    seuilJours: 45,
    jalons: [
      { titre: "Attestation sur l'honneur signée", delaiJours: 7 },
      { titre: "Dossier déposé auprès de l'obligé", delaiJours: 14 },
    ],
  },
  {
    id: "SOLDE",
    label: "Soldé",
    court: "Soldé",
    description: "Prime versée, facturation soldée.",
    seuilJours: Number.POSITIVE_INFINITY,
    jalons: [],
  },
] as const;

export const PHASE_IDS: readonly ProjetPhase[] = PHASES.map((p) => p.id);

export function phaseDef(id: ProjetPhase): PhaseDef {
  const def = PHASES.find((p) => p.id === id);
  if (!def) throw new Error(`Phase inconnue : ${id}`);
  return def;
}

/** Rang de la phase (0 = qualification). */
export function phaseIndex(id: ProjetPhase): number {
  return PHASE_IDS.indexOf(id);
}

export function isProjetPhase(v: unknown): v is ProjetPhase {
  return typeof v === "string" && (PHASE_IDS as readonly string[]).includes(v);
}
