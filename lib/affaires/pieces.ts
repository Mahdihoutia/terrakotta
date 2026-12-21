/**
 * Modèle des pièces justificatives d'un dossier CEE.
 *
 * La liste est calculée à partir de la fiche CEE du projet ; seuls les statuts
 * saisis sont stockés en base (table `pieces_dossier`, clé projet + code).
 * Les règles d'ordre des dates reprennent les points contrôlés lors d'un
 * dépôt : rôle actif et incitatif de l'obligé antérieur à l'engagement,
 * étude préalable remise au plus tard à l'engagement, achèvement après
 * l'engagement, attestation sur l'honneur après l'achèvement.
 */

import type { ProjetPhase } from "./phases";

export type PieceStatut = "A_FOURNIR" | "RECUE" | "VALIDEE" | "NON_APPLICABLE";

export interface PieceModele {
  code: string;
  libelle: string;
  aide: string;
  /** Phase à partir de laquelle la pièce est attendue. */
  phaseRequise: ProjetPhase;
  /** La date du document sert aux contrôles d'ordre des dates. */
  avecDate: boolean;
}

const PIECES_COMMUNES: PieceModele[] = [
  {
    code: "CADRE_CONTRIBUTION",
    libelle: "Offre CEE de l'obligé signée (cadre de contribution)",
    aide: "Prouve le rôle actif et incitatif : signée avant le devis.",
    phaseRequise: "OFFRE_SIGNEE",
    avecDate: true,
  },
  {
    code: "DEVIS_SIGNE",
    libelle: "Devis daté et signé",
    aide: "Sa date de signature est la date d'engagement de l'opération.",
    phaseRequise: "OFFRE_SIGNEE",
    avecDate: true,
  },
  {
    code: "RGE_INSTALLATEUR",
    libelle: "Qualification RGE de l'installateur",
    aide: "Valide à la date d'engagement, dans le domaine des travaux.",
    phaseRequise: "OFFRE_SIGNEE",
    avecDate: false,
  },
  {
    code: "FICHES_TECHNIQUES",
    libelle: "Fiches techniques des équipements posés",
    aide: "Marque, référence et performances exigées par la fiche.",
    phaseRequise: "TRAVAUX",
    avecDate: false,
  },
  {
    code: "PV_RECEPTION",
    libelle: "PV de réception des travaux",
    aide: "Signé par le bénéficiaire et l'installateur.",
    phaseRequise: "RECEPTION",
    avecDate: true,
  },
  {
    code: "FACTURE_TRAVAUX",
    libelle: "Facture des travaux",
    aide: "Sa date vaut date d'achèvement de l'opération.",
    phaseRequise: "RECEPTION",
    avecDate: true,
  },
  {
    code: "PHOTOS",
    libelle: "Photos avant et après travaux",
    aide: "Équipement, plaque signalétique, chaufferie.",
    phaseRequise: "RECEPTION",
    avecDate: false,
  },
  {
    code: "ATTESTATION_HONNEUR",
    libelle: "Attestation sur l'honneur signée",
    aide: "Signée après l'achèvement des travaux.",
    phaseRequise: "DOSSIER_CEE",
    avecDate: true,
  },
];

const ETUDE_DIMENSIONNEMENT: PieceModele = {
  code: "ETUDE_DIMENSIONNEMENT",
  libelle: "Étude de dimensionnement datée et signée",
  aide: "Remise au bénéficiaire au plus tard à l'engagement.",
  phaseRequise: "ETUDE",
  avecDate: true,
};

/** Fiches qui exigent une étude de dimensionnement préalable. */
const FICHES_AVEC_ETUDE = new Set(["BAR-TH-179", "BAT-TH-163"]);

const PIECES_SPECIFIQUES: Record<string, PieceModele[]> = {
  "BAR-TH-179": [
    {
      code: "NON_CUMUL_169",
      libelle: "Engagement de non-cumul avec BAR-TH-169",
      aide: "Requis quand la PAC assure aussi l'eau chaude sanitaire.",
      phaseRequise: "DOSSIER_CEE",
      avecDate: false,
    },
  ],
};

/** Liste ordonnée des pièces attendues pour une fiche CEE (ou un dossier générique). */
export function piecesPourFiche(ficheCee: string | null | undefined): PieceModele[] {
  const fiche = ficheCee?.trim().toUpperCase() ?? "";
  const liste: PieceModele[] = [];
  if (FICHES_AVEC_ETUDE.has(fiche)) liste.push(ETUDE_DIMENSIONNEMENT);
  liste.push(...PIECES_COMMUNES);
  liste.push(...(PIECES_SPECIFIQUES[fiche] ?? []));
  return liste;
}

export interface PieceSaisie {
  code: string;
  statut: PieceStatut;
  dateDocument: Date | null;
  commentaire: string | null;
}

export interface PieceEtat extends PieceModele {
  statut: PieceStatut;
  dateDocument: string | null;
  commentaire: string | null;
}

/** Fusionne le modèle et les saisies (une saisie absente = « à fournir »). */
export function fusionnerPieces(
  ficheCee: string | null | undefined,
  saisies: PieceSaisie[],
): PieceEtat[] {
  const parCode = new Map(saisies.map((s) => [s.code, s]));
  return piecesPourFiche(ficheCee).map((m) => {
    const s = parCode.get(m.code);
    return {
      ...m,
      statut: s?.statut ?? "A_FOURNIR",
      dateDocument: s?.dateDocument ? s.dateDocument.toISOString() : null,
      commentaire: s?.commentaire ?? null,
    };
  });
}

export function pieceFournie(statut: PieceStatut): boolean {
  return statut === "RECUE" || statut === "VALIDEE";
}

export interface RegleDate {
  avant: string;
  apres: string;
  message: string;
}

/** Couples (A doit être daté au plus tard le jour de B). */
export const REGLES_DATES: readonly RegleDate[] = [
  {
    avant: "CADRE_CONTRIBUTION",
    apres: "DEVIS_SIGNE",
    message: "L'offre CEE de l'obligé doit être signée avant le devis (rôle incitatif).",
  },
  {
    avant: "ETUDE_DIMENSIONNEMENT",
    apres: "DEVIS_SIGNE",
    message: "L'étude de dimensionnement doit être datée au plus tard à la signature du devis.",
  },
  {
    avant: "DEVIS_SIGNE",
    apres: "FACTURE_TRAVAUX",
    message: "La facture des travaux ne peut pas précéder la signature du devis.",
  },
  {
    avant: "DEVIS_SIGNE",
    apres: "PV_RECEPTION",
    message: "La réception ne peut pas précéder la signature du devis.",
  },
  {
    avant: "FACTURE_TRAVAUX",
    apres: "ATTESTATION_HONNEUR",
    message: "L'attestation sur l'honneur doit être signée après la facture des travaux.",
  },
];
