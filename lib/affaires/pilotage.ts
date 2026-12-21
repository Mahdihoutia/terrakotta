import { prisma } from "@/lib/db";
import { calculerAlertes, joursDepuis, type Alerte } from "./cockpit";
import { fusionnerPieces } from "./pieces";
import type { ProjetPhase } from "./phases";
import {
  calculerPipeline,
  calculerPlanning,
  calculerPortefeuilleCee,
  type AffairePilotage,
  type EtapePipeline,
  type Planning,
  type PosteCee,
} from "./pilotage-calc";

export interface ActionSemaine {
  id: string;
  titre: string;
  echeance: string;
  projetId: string;
  projetTitre: string;
  clientNom: string;
}

export interface RdvSemaine {
  id: string;
  titre: string;
  type: string;
  date: string;
  heureDebut: string;
  lieu: string | null;
  clientNom: string | null;
}

export interface DossierBloque {
  id: string;
  titre: string;
  clientNom: string;
  phase: ProjetPhase;
  joursDansPhase: number;
  alertes: Alerte[];
}

export interface Pilotage {
  semaine: {
    enRetard: ActionSemaine[];
    nbEnRetard: number;
    aVenir: ActionSemaine[];
    rdv: RdvSemaine[];
    devisARelancer: number;
    leadsNouveaux: number;
  };
  pipeline: EtapePipeline[];
  portefeuille: PosteCee[];
  bloques: DossierBloque[];
  nbBloques: number;
  planning: Planning;
  affairesActives: number;
}

const JOUR = 86_400_000;

function nomClient(c: { nom: string; prenom: string | null; raisonSociale: string | null }): string {
  return c.raisonSociale ?? [c.prenom, c.nom].filter(Boolean).join(" ");
}

/**
 * Tout ce que la page d'accueil affiche pour piloter l'activité.
 * Une requête principale (affaires + relations utiles) et 4 requêtes légères.
 */
export async function loadPilotage(maintenant = new Date()): Promise<Pilotage> {
  const debutJour = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate());
  const finSemaine = new Date(debutJour.getTime() + 8 * JOUR);

  const [projets, evenements, devisARelancer, leadsNouveaux] = await Promise.all([
    prisma.projet.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        titre: true,
        statut: true,
        phase: true,
        phaseDepuis: true,
        ficheCee: true,
        budgetPrevu: true,
        dateDebut: true,
        dateFin: true,
        client: { select: { nom: true, prenom: true, raisonSociale: true } },
        jalons: {
          where: { fait: false },
          select: { id: true, titre: true, echeance: true, fait: true, phase: true },
          orderBy: { echeance: "asc" },
        },
        pieces: { select: { code: true, statut: true, dateDocument: true, commentaire: true } },
        intervenants: { select: { role: true } },
        devis: { where: { deletedAt: null, statut: "ACCEPTE" }, select: { montantHT: true } },
        aides: {
          where: { deletedAt: null },
          select: { type: true, statut: true, montant: true, kwhCumac: true, prixUnitaire: true, fiche: true },
        },
      },
    }),
    prisma.evenement.findMany({
      where: { deletedAt: null, date: { gte: debutJour, lt: finSemaine } },
      orderBy: [{ date: "asc" }, { heureDebut: "asc" }],
      take: 12,
      select: {
        id: true,
        titre: true,
        type: true,
        date: true,
        heureDebut: true,
        lieu: true,
        client: { select: { nom: true, prenom: true, raisonSociale: true } },
      },
    }),
    prisma.devis.count({
      where: { deletedAt: null, statut: "ENVOYE", updatedAt: { lt: new Date(maintenant.getTime() - 7 * JOUR) } },
    }),
    prisma.lead.count({
      where: { deletedAt: null, statut: "NOUVEAU", dateCreation: { gte: new Date(maintenant.getTime() - 14 * JOUR) } },
    }),
  ]);

  const affaires: AffairePilotage[] = projets.map((p) => ({
    id: p.id,
    titre: p.titre,
    clientNom: nomClient(p.client),
    statut: p.statut,
    phase: p.phase,
    budgetPrevu: p.budgetPrevu != null ? Number(p.budgetPrevu) : null,
    devisSigneHT: p.devis.reduce((s, d) => s + Number(d.montantHT), 0),
    aides: p.aides.map((a) => ({
      type: a.type,
      statut: a.statut,
      montant: a.montant != null ? Number(a.montant) : null,
      kwhCumac: a.kwhCumac != null ? Number(a.kwhCumac) : null,
      prixUnitaire: a.prixUnitaire != null ? Number(a.prixUnitaire) : null,
    })),
    dateDebut: p.dateDebut?.toISOString() ?? null,
    dateFin: p.dateFin?.toISOString() ?? null,
  }));

  const actives = projets.filter((p) => p.statut !== "ANNULE" && p.statut !== "TERMINE");
  const aujourdhui = debutJour.toISOString().slice(0, 10);
  const actions: ActionSemaine[] = actives.flatMap((p) =>
    p.jalons.map((j) => ({
      id: j.id,
      titre: j.titre,
      echeance: j.echeance.toISOString(),
      projetId: p.id,
      projetTitre: p.titre,
      clientNom: nomClient(p.client),
    })),
  );
  actions.sort((a, b) => a.echeance.localeCompare(b.echeance));
  const enRetard = actions.filter((a) => a.echeance.slice(0, 10) < aujourdhui);
  const aVenir = actions.filter(
    (a) => a.echeance.slice(0, 10) >= aujourdhui && new Date(a.echeance) < finSemaine,
  );

  const ordreNiveau = { danger: 0, warning: 1, info: 2 } as const;
  const bloques: DossierBloque[] = actives
    .map((p) => {
      const phaseDepuis = p.phaseDepuis.toISOString();
      const fiche = p.ficheCee ?? p.aides.find((a) => a.type === "CEE" && a.fiche)?.fiche ?? null;
      const alertes = calculerAlertes({
        phase: p.phase,
        phaseDepuis,
        statut: p.statut,
        jalons: p.jalons.map((j) => ({ ...j, echeance: j.echeance.toISOString() })),
        pieces: fusionnerPieces(fiche, p.pieces),
        intervenants: p.intervenants,
        maintenant,
      }).filter((a) => a.niveau !== "info");
      return {
        id: p.id,
        titre: p.titre,
        clientNom: nomClient(p.client),
        phase: p.phase,
        joursDansPhase: joursDepuis(phaseDepuis, maintenant),
        alertes,
      };
    })
    .filter((d) => d.alertes.length > 0)
    .sort(
      (a, b) =>
        ordreNiveau[a.alertes[0].niveau] - ordreNiveau[b.alertes[0].niveau] ||
        b.alertes.length - a.alertes.length ||
        b.joursDansPhase - a.joursDansPhase,
    );

  return {
    semaine: {
      enRetard: enRetard.slice(0, 6),
      nbEnRetard: enRetard.length,
      aVenir: aVenir.slice(0, 10),
      rdv: evenements.map((e) => ({
        id: e.id,
        titre: e.titre,
        type: e.type,
        date: e.date.toISOString(),
        heureDebut: e.heureDebut,
        lieu: e.lieu,
        clientNom: e.client ? nomClient(e.client) : null,
      })),
      devisARelancer,
      leadsNouveaux,
    },
    pipeline: calculerPipeline(affaires),
    portefeuille: calculerPortefeuilleCee(affaires),
    bloques: bloques.slice(0, 6),
    nbBloques: bloques.length,
    planning: calculerPlanning(affaires, maintenant),
    affairesActives: actives.length,
  };
}
