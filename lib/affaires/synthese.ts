/** Types et règles de la synthèse d'un compte — sans accès base (utilisable côté client). */

/** Indicateurs de pilotage d'un compte client, calculés en base. */
export interface SyntheseCompte {
  dernierEchange: string | null;
  prochaineAction: { titre: string; echeance: string; projetId: string } | null;
  affairesActives: number;
  affairesTotal: number;
  caSigneHT: number;
  caFactureHT: number;
  interlocuteurPrincipal: string | null;
  nbInterlocuteurs: number;
}

export const SYNTHESE_VIDE: SyntheseCompte = {
  dernierEchange: null,
  prochaineAction: null,
  affairesActives: 0,
  affairesTotal: 0,
  caSigneHT: 0,
  caFactureHT: 0,
  interlocuteurPrincipal: null,
  nbInterlocuteurs: 0,
};

/** Seuil au-delà duquel un compte actif est « à relancer ». */
export const JOURS_RELANCE = 30;

export function aRelancer(s: Pick<SyntheseCompte, "dernierEchange">, statut: string, maintenant = new Date()): boolean {
  if (statut === "PERDU") return false;
  if (!s.dernierEchange) return true;
  return maintenant.getTime() - new Date(s.dernierEchange).getTime() > JOURS_RELANCE * 86_400_000;
}
