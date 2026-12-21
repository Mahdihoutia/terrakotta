import { prisma } from "@/lib/db";
import { SYNTHESE_VIDE, type SyntheseCompte } from "./synthese";

export { SYNTHESE_VIDE, type SyntheseCompte } from "./synthese";
export { JOURS_RELANCE, aRelancer } from "./synthese";

const STATUTS_INACTIFS = ["ANNULE", "TERMINE"] as const;

/**
 * Synthèse de plusieurs comptes en 6 requêtes groupées, quel que soit leur nombre
 * (pas de requête par compte).
 */
export async function loadSyntheseComptes(clientIds: string[]): Promise<Map<string, SyntheseCompte>> {
  const result = new Map<string, SyntheseCompte>(clientIds.map((id) => [id, { ...SYNTHESE_VIDE }]));
  if (clientIds.length === 0) return result;
  const inClients = { in: clientIds };

  const [echanges, projets, jalons, devis, factures, interlocuteurs] = await Promise.all([
    prisma.activite.groupBy({
      by: ["clientId"],
      where: { clientId: inClients, deletedAt: null, type: { not: "PHASE" } },
      _max: { date: true },
    }),
    prisma.projet.findMany({
      where: { clientId: inClients, deletedAt: null },
      select: { clientId: true, statut: true },
    }),
    prisma.jalon.findMany({
      where: {
        fait: false,
        projet: { clientId: inClients, deletedAt: null, statut: { notIn: [...STATUTS_INACTIFS] } },
      },
      orderBy: { echeance: "asc" },
      select: { titre: true, echeance: true, projetId: true, projet: { select: { clientId: true } } },
    }),
    prisma.devis.groupBy({
      by: ["clientId"],
      where: { clientId: inClients, deletedAt: null, statut: "ACCEPTE" },
      _sum: { montantHT: true },
    }),
    prisma.facture.groupBy({
      by: ["clientId"],
      where: { clientId: inClients, deletedAt: null, statut: { notIn: ["BROUILLON", "ANNULEE"] } },
      _sum: { montantHT: true },
    }),
    prisma.interlocuteur.findMany({
      where: { clientId: inClients, deletedAt: null },
      orderBy: [{ principal: "desc" }, { createdAt: "asc" }],
      select: { clientId: true, nom: true, prenom: true },
    }),
  ]);

  const get = (id: string | null): SyntheseCompte | undefined => (id ? result.get(id) : undefined);

  for (const e of echanges) {
    const s = get(e.clientId);
    if (s && e._max.date) s.dernierEchange = e._max.date.toISOString();
  }
  for (const p of projets) {
    const s = get(p.clientId);
    if (!s) continue;
    s.affairesTotal += 1;
    if (!(STATUTS_INACTIFS as readonly string[]).includes(p.statut)) s.affairesActives += 1;
  }
  for (const j of jalons) {
    const s = get(j.projet.clientId);
    if (s && !s.prochaineAction) {
      s.prochaineAction = { titre: j.titre, echeance: j.echeance.toISOString(), projetId: j.projetId };
    }
  }
  for (const d of devis) {
    const s = get(d.clientId);
    if (s) s.caSigneHT = Number(d._sum.montantHT ?? 0);
  }
  for (const f of factures) {
    const s = get(f.clientId);
    if (s) s.caFactureHT = Number(f._sum.montantHT ?? 0);
  }
  for (const i of interlocuteurs) {
    const s = get(i.clientId);
    if (!s) continue;
    s.nbInterlocuteurs += 1;
    if (!s.interlocuteurPrincipal) s.interlocuteurPrincipal = [i.prenom, i.nom].filter(Boolean).join(" ");
  }
  return result;
}
