import { prisma } from "@/lib/db";
import { calculerAlertes, calculerFinances, joursDepuis, prochaineAction } from "./cockpit";
import { fusionnerPieces } from "./pieces";
import { serializeActivite, serializeInterlocuteur, serializeIntervenant } from "./serialize";
import type { CockpitDTO } from "./types";

/**
 * Charge en une passe tout ce que le cockpit d'affaire affiche.
 * Les requêtes sont limitées aux colonnes utiles (pas de lignes de devis).
 */
export async function loadCockpit(projetId: string): Promise<CockpitDTO | null> {
  const p = await prisma.projet.findFirst({
    where: { id: projetId, deletedAt: null },
    select: {
      id: true,
      titre: true,
      statut: true,
      phase: true,
      phaseDepuis: true,
      ficheCee: true,
      adresseChantier: true,
      budgetPrevu: true,
      client: {
        select: {
          id: true,
          nom: true,
          prenom: true,
          raisonSociale: true,
          interlocuteurs: {
            where: { deletedAt: null },
            orderBy: [{ principal: "desc" }, { createdAt: "asc" }],
          },
        },
      },
      jalons: {
        select: { id: true, titre: true, echeance: true, fait: true, phase: true },
        orderBy: { echeance: "asc" },
      },
      devis: { where: { deletedAt: null }, select: { statut: true, montantHT: true } },
      factures: { where: { deletedAt: null }, select: { statut: true, montantHT: true } },
      aides: {
        where: { deletedAt: null },
        select: { type: true, statut: true, montant: true, kwhCumac: true, prixUnitaire: true, fiche: true },
      },
      pieces: { select: { code: true, statut: true, dateDocument: true, commentaire: true } },
      intervenants: { orderBy: { createdAt: "asc" } },
      activites: {
        where: { deletedAt: null },
        orderBy: { date: "desc" },
        take: 30,
        include: { interlocuteur: { select: { nom: true, prenom: true } } },
      },
    },
  });
  if (!p) return null;

  const maintenant = new Date();
  const ficheCee =
    p.ficheCee ?? p.aides.find((a) => a.type === "CEE" && a.fiche)?.fiche ?? null;
  const jalons = p.jalons.map((j) => ({
    id: j.id,
    titre: j.titre,
    echeance: j.echeance.toISOString(),
    fait: j.fait,
    phase: j.phase,
  }));
  const pieces = fusionnerPieces(ficheCee, p.pieces);
  const intervenants = p.intervenants.map(serializeIntervenant);
  const phaseDepuis = p.phaseDepuis.toISOString();

  return {
    projet: {
      id: p.id,
      titre: p.titre,
      statut: p.statut,
      phase: p.phase,
      phaseDepuis,
      joursDansPhase: joursDepuis(phaseDepuis, maintenant),
      ficheCee,
      adresseChantier: p.adresseChantier,
    },
    client: {
      id: p.client.id,
      nom: [p.client.prenom, p.client.nom].filter(Boolean).join(" "),
      raisonSociale: p.client.raisonSociale,
      interlocuteurs: p.client.interlocuteurs.map(serializeInterlocuteur),
    },
    jalons,
    prochaineAction: prochaineAction(jalons),
    pieces,
    alertes: calculerAlertes({
      phase: p.phase,
      phaseDepuis,
      statut: p.statut,
      jalons,
      pieces,
      intervenants,
      maintenant,
    }),
    finances: calculerFinances({
      budgetPrevu: p.budgetPrevu != null ? Number(p.budgetPrevu) : null,
      devis: p.devis.map((d) => ({ statut: d.statut, montantHT: Number(d.montantHT) })),
      factures: p.factures.map((f) => ({ statut: f.statut, montantHT: Number(f.montantHT) })),
      aides: p.aides.map((a) => ({
        type: a.type,
        statut: a.statut,
        montant: a.montant != null ? Number(a.montant) : null,
        kwhCumac: a.kwhCumac != null ? Number(a.kwhCumac) : null,
        prixUnitaire: a.prixUnitaire != null ? Number(a.prixUnitaire) : null,
      })),
    }),
    intervenants,
    activites: p.activites.map((a) => serializeActivite({ ...a, projet: { titre: p.titre } })),
  };
}
