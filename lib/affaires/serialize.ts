import type {
  Activite,
  Interlocuteur,
  ProjetIntervenant,
} from "@prisma/client";
import type { ActiviteDTO, InterlocuteurDTO, IntervenantDTO } from "./types";

export function serializeInterlocuteur(i: Interlocuteur): InterlocuteurDTO {
  return {
    id: i.id,
    clientId: i.clientId,
    nom: i.nom,
    prenom: i.prenom,
    role: i.role,
    email: i.email,
    telephone: i.telephone,
    principal: i.principal,
    notes: i.notes,
  };
}

export function serializeIntervenant(i: ProjetIntervenant): IntervenantDTO {
  return {
    id: i.id,
    projetId: i.projetId,
    role: i.role,
    societe: i.societe,
    nom: i.nom,
    email: i.email,
    telephone: i.telephone,
    reference: i.reference,
    notes: i.notes,
  };
}

export function serializeActivite(
  a: Activite & {
    projet?: { titre: string } | null;
    interlocuteur?: { nom: string; prenom: string | null } | null;
  },
): ActiviteDTO {
  return {
    id: a.id,
    type: a.type,
    contenu: a.contenu,
    date: a.date.toISOString(),
    clientId: a.clientId,
    projetId: a.projetId,
    projetTitre: a.projet?.titre ?? null,
    interlocuteurId: a.interlocuteurId,
    interlocuteurNom: a.interlocuteur
      ? [a.interlocuteur.prenom, a.interlocuteur.nom].filter(Boolean).join(" ")
      : null,
  };
}

/** Champ texte optionnel : chaîne vide → null. */
export function videVersNull(v: string | null | undefined): string | null {
  if (v == null) return null;
  const t = v.trim();
  return t === "" ? null : t;
}
