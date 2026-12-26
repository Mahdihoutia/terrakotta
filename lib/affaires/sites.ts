/** Adresse d'un site de chantier : règles d'affichage partagées client / serveur. */

export interface AdresseSite {
  nom?: string | null;
  adresse: string;
  codePostal?: string | null;
  ville?: string | null;
}

/** « 12 rue des Lilas, 69003 Lyon » — c'est aussi la valeur copiée dans `projet.adresseChantier`. */
export function formaterAdresse(s: AdresseSite): string {
  const commune = [s.codePostal, s.ville].map((v) => v?.trim()).filter(Boolean).join(" ");
  return [s.adresse.trim(), commune].filter(Boolean).join(", ");
}

/** « Résidence Les Oliviers — 12 rue des Lilas, 69003 Lyon » */
export function libelleSite(s: AdresseSite): string {
  return [s.nom?.trim(), formaterAdresse(s)].filter(Boolean).join(" — ");
}
