/** Contrats JSON partagés entre les routes API et l'interface (cockpit, CRM). */

import type { Alerte, Finances, JalonLite } from "./cockpit";
import type { ProjetPhase } from "./phases";
import type { PieceEtat } from "./pieces";

export type ActiviteType = "NOTE" | "APPEL" | "EMAIL" | "VISITE" | "REUNION" | "PHASE";

export type IntervenantRole =
  | "INSTALLATEUR"
  | "BUREAU_ETUDE"
  | "OBLIGE"
  | "MAITRE_OEUVRE"
  | "SYNDIC"
  | "GESTIONNAIRE"
  | "AUTRE";

export const INTERVENANT_ROLES: { id: IntervenantRole; label: string }[] = [
  { id: "INSTALLATEUR", label: "Installateur RGE" },
  { id: "OBLIGE", label: "Obligé / délégataire CEE" },
  { id: "BUREAU_ETUDE", label: "Bureau d'étude" },
  { id: "MAITRE_OEUVRE", label: "Maître d'œuvre" },
  { id: "SYNDIC", label: "Syndic" },
  { id: "GESTIONNAIRE", label: "Gestionnaire" },
  { id: "AUTRE", label: "Autre" },
];

export const ACTIVITE_TYPES: { id: Exclude<ActiviteType, "PHASE">; label: string }[] = [
  { id: "NOTE", label: "Note" },
  { id: "APPEL", label: "Appel" },
  { id: "EMAIL", label: "E-mail" },
  { id: "VISITE", label: "Visite" },
  { id: "REUNION", label: "Réunion" },
];

export interface InterlocuteurDTO {
  id: string;
  clientId: string;
  nom: string;
  prenom: string | null;
  role: string | null;
  email: string | null;
  telephone: string | null;
  principal: boolean;
  notes: string | null;
}

export interface SiteDTO {
  id: string;
  clientId: string;
  nom: string | null;
  adresse: string;
  codePostal: string | null;
  ville: string | null;
  notes: string | null;
  projets: { id: string; titre: string; statut: string; phase: ProjetPhase }[];
}

export interface ActiviteDTO {
  id: string;
  type: ActiviteType;
  contenu: string;
  date: string;
  clientId: string | null;
  projetId: string | null;
  projetTitre: string | null;
  interlocuteurId: string | null;
  interlocuteurNom: string | null;
}

export interface IntervenantDTO {
  id: string;
  projetId: string;
  role: IntervenantRole;
  societe: string | null;
  nom: string | null;
  email: string | null;
  telephone: string | null;
  reference: string | null;
  notes: string | null;
}

export interface CockpitDTO {
  projet: {
    id: string;
    titre: string;
    statut: string;
    phase: ProjetPhase;
    phaseDepuis: string;
    joursDansPhase: number;
    ficheCee: string | null;
    adresseChantier: string | null;
  };
  client: {
    id: string;
    nom: string;
    raisonSociale: string | null;
    interlocuteurs: InterlocuteurDTO[];
  };
  jalons: JalonLite[];
  prochaineAction: JalonLite | null;
  pieces: PieceEtat[];
  alertes: Alerte[];
  finances: Finances;
  intervenants: IntervenantDTO[];
  activites: ActiviteDTO[];
}
