import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { z } from "zod";
import { DESTRUCTIVE_ROLES, MUTATION_ROLES, READ_ROLES, ensureRole } from "@/lib/auth-helpers";
import { chargerSiteDuClient } from "@/lib/affaires/site-du-client";
import { formaterAdresse } from "@/lib/affaires/sites";
import { getLatestCalcul, readCalcul } from "@/lib/calcul-snapshot";

interface IndicateursEnergetiques {
  cepKwhM2: number | null;
  gesKgM2: number | null;
  classeDpe: string | null;
  classeGes: string | null;
  classeFinale: string | null;
  hTotalWK: number | null;
  pertesTBaseW: number | null;
  calculeLe: string | null;
  moteurVersion: string | null;
}

/** Charge le dernier snapshot DPE + le dernier snapshot DEPERDITIONS
 *  et expose un objet plat lisible côté UI (null si rien à montrer). */
async function loadIndicateursEnergetiques(
  projetId: string,
): Promise<IndicateursEnergetiques | null> {
  const [dpeCalc, depCalc] = await Promise.all([
    getLatestCalcul(projetId, "DPE"),
    getLatestCalcul(projetId, "DEPERDITIONS"),
  ]);

  if (!dpeCalc && !depCalc) return null;

  let cepKwhM2: number | null = null;
  let gesKgM2: number | null = null;
  let classeDpe: string | null = null;
  let classeGes: string | null = null;
  let classeFinale: string | null = null;
  let calculeLe: string | null = null;
  let moteurVersion: string | null = null;

  if (dpeCalc) {
    try {
      const { outputs } = readCalcul<unknown, {
        cep_kwh_m2?: number;
        ges_kg_m2?: number;
        classe_dpe?: string;
        classe_ges?: string;
        classe_finale?: string;
      }>(dpeCalc);
      cepKwhM2 = Number.isFinite(outputs.cep_kwh_m2) ? Number(outputs.cep_kwh_m2) : null;
      gesKgM2 = Number.isFinite(outputs.ges_kg_m2) ? Number(outputs.ges_kg_m2) : null;
      classeDpe = outputs.classe_dpe ?? null;
      classeGes = outputs.classe_ges ?? null;
      classeFinale = outputs.classe_finale ?? null;
      calculeLe = dpeCalc.createdAt.toISOString();
      moteurVersion = dpeCalc.moteurVersion;
    } catch {
      // outputsJson corrompu — on ignore plutôt que de casser la fiche
    }
  }

  let hTotalWK: number | null = null;
  let pertesTBaseW: number | null = null;
  if (depCalc) {
    try {
      const { outputs } = readCalcul<unknown, {
        hTotal?: number;
        pertesT_base?: number;
      }>(depCalc);
      hTotalWK = Number.isFinite(outputs.hTotal) ? Number(outputs.hTotal) : null;
      pertesTBaseW = Number.isFinite(outputs.pertesT_base) ? Number(outputs.pertesT_base) : null;
      // Si pas de DPE, on remonte la date/version du dernier calcul disponible.
      if (!calculeLe) calculeLe = depCalc.createdAt.toISOString();
      if (!moteurVersion) moteurVersion = depCalc.moteurVersion;
    } catch {
      // idem
    }
  }

  return {
    cepKwhM2,
    gesKgM2,
    classeDpe,
    classeGes,
    classeFinale,
    hTotalWK,
    pertesTBaseW,
    calculeLe,
    moteurVersion,
  };
}

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** Serialize a detailed Projet row (with full relations) for JSON responses */
function serializeProjetDetail(p: {
  id: string;
  titre: string;
  description: string | null;
  statut: string;
  typeClient: string;
  categorieCible: string;
  typeTravaux: string | null;
  adresseChantier: string | null;
  siteId: string | null;
  site: { nom: string | null } | null;
  budgetPrevu: unknown;
  budgetDepense: unknown;
  dateDebut: Date | null;
  dateFin: Date | null;
  clientId: string;
  client: {
    id: string;
    nom: string;
    prenom: string | null;
    email: string | null;
    telephone: string | null;
    type: string;
  };
  jalons: {
    id: string;
    titre: string;
    echeance: Date;
    fait: boolean;
  }[];
  devis: {
    id: string;
    numero: string;
    objet: string | null;
    statut: string;
    montantHT: unknown;
    tauxTVA: unknown;
    dateEmis: Date;
    dateValide: Date | null;
    lignes: {
      id: string;
      designation: string;
      unite: string;
      quantite: unknown;
      prixUnitHT: unknown;
      tauxTVA: unknown;
      ordre: number;
    }[];
  }[];
  aides: {
    id: string;
    type: string;
    nom: string;
    montant: unknown;
    numeroDossier: string | null;
    statut: string;
    dateDepot: Date | null;
    dateAccord: Date | null;
    notes: string | null;
  }[];
  documents: {
    id: string;
    titre: string;
    reference: string;
    type: string;
    statut: string;
    clientNom: string | null;
    createdAt: Date;
    updatedAt: Date;
  }[];
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: p.id,
    titre: p.titre,
    description: p.description,
    statut: p.statut,
    typeClient: p.typeClient,
    categorieCible: p.categorieCible,
    typeTravaux: p.typeTravaux,
    adresseChantier: p.adresseChantier,
    siteId: p.siteId,
    siteNom: p.site?.nom ?? null,
    budgetPrevu: p.budgetPrevu ? Number(p.budgetPrevu) : null,
    budgetDepense: p.budgetDepense ? Number(p.budgetDepense) : null,
    dateDebut: p.dateDebut ? p.dateDebut.toISOString() : null,
    dateFin: p.dateFin ? p.dateFin.toISOString() : null,
    clientId: p.clientId,
    client: p.client,
    jalons: p.jalons.map((j) => ({
      id: j.id,
      titre: j.titre,
      echeance: j.echeance.toISOString(),
      fait: j.fait,
    })),
    devis: p.devis.map((d) => ({
      id: d.id,
      numero: d.numero,
      objet: d.objet,
      statut: d.statut,
      montantHT: Number(d.montantHT),
      tauxTVA: Number(d.tauxTVA),
      dateEmis: d.dateEmis.toISOString(),
      dateValide: d.dateValide ? d.dateValide.toISOString() : null,
      lignes: d.lignes.map((l) => ({
        id: l.id,
        designation: l.designation,
        unite: l.unite,
        quantite: Number(l.quantite),
        prixUnitHT: Number(l.prixUnitHT),
        tauxTVA: Number(l.tauxTVA),
        ordre: l.ordre,
      })),
    })),
    aides: p.aides.map((a) => ({
      id: a.id,
      type: a.type,
      nom: a.nom,
      montant: a.montant ? Number(a.montant) : null,
      numeroDossier: a.numeroDossier,
      statut: a.statut,
      dateDepot: a.dateDepot ? a.dateDepot.toISOString() : null,
      dateAccord: a.dateAccord ? a.dateAccord.toISOString() : null,
      notes: a.notes,
    })),
    documents: p.documents.map((d) => ({
      id: d.id,
      titre: d.titre,
      reference: d.reference,
      type: d.type,
      statut: d.statut,
      clientNom: d.clientNom,
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    })),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

const includeDetailRelations = {
  site: { select: { nom: true } },
  client: {
    select: {
      id: true,
      nom: true,
      prenom: true,
      email: true,
      telephone: true,
      type: true,
    },
  },
  jalons: {
    select: { id: true, titre: true, echeance: true, fait: true },
    orderBy: { echeance: "asc" as const },
  },
  devis: {
    select: {
      id: true,
      numero: true,
      objet: true,
      statut: true,
      montantHT: true,
      tauxTVA: true,
      dateEmis: true,
      dateValide: true,
      lignes: {
        select: {
          id: true,
          designation: true,
          unite: true,
          quantite: true,
          prixUnitHT: true,
          tauxTVA: true,
          ordre: true,
        },
        orderBy: { ordre: "asc" as const },
      },
    },
    orderBy: { dateEmis: "desc" as const },
  },
  aides: {
    select: {
      id: true,
      type: true,
      nom: true,
      montant: true,
      numeroDossier: true,
      statut: true,
      dateDepot: true,
      dateAccord: true,
      notes: true,
    },
    orderBy: { createdAt: "desc" as const },
  },
  documents: {
    select: {
      id: true,
      titre: true,
      reference: true,
      type: true,
      statut: true,
      clientNom: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: "desc" as const },
  },
};

/** GET /api/projets/[id] — Détail d'un projet avec relations complètes */
export async function GET(_request: Request, context: RouteContext) {
  const guard = await ensureRole(READ_ROLES);
  if (guard) return guard;

  const { id } = await context.params;
  const projet = await prisma.projet.findFirst({
    where: { id, deletedAt: null },
    include: includeDetailRelations,
  });

  if (!projet) {
    return NextResponse.json({ error: "Projet introuvable" }, { status: 404 });
  }

  const indicateursEnergetiques = await loadIndicateursEnergetiques(id);

  return NextResponse.json({
    ...serializeProjetDetail(projet),
    indicateursEnergetiques,
  });
}

const updateProjetSchema = z.object({
  titre: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  statut: z
    .enum(["EN_ATTENTE", "EN_COURS", "EN_PAUSE", "TERMINE", "ANNULE"])
    .optional(),
  typeClient: z
    .enum(["PARTICULIER", "PROFESSIONNEL", "COLLECTIVITE"])
    .optional(),
  categorieCible: z
    .enum([
      "PARTICULIER",
      "RESIDENTIEL_COLLECTIF",
      "TERTIAIRE",
      "INDUSTRIE",
      "AGRICULTURE",
    ])
    .optional(),
  typeTravaux: z.string().nullable().optional(),
  /** Site de chantier du client. L'adresse du projet en est déduite. */
  siteId: z.string().min(1).nullable().optional(),
  budgetPrevu: z.number().nullable().optional(),
  budgetDepense: z.number().nullable().optional(),
  dateDebut: z.string().datetime({ offset: true }).nullable().optional(),
  dateFin: z.string().datetime({ offset: true }).nullable().optional(),
  clientId: z.string().min(1).optional(),
  // Précision thermique
  nbOccupants: z.number().int().min(0).max(20).nullable().optional(),
  inertie: z.enum(["LEGERE", "MOYENNE", "LOURDE"]).nullable().optional(),
  intermittenceChauffage: z.boolean().optional(),
  permeabiliteAir: z.number().nonnegative().nullable().optional(),
  // Calibration facture
  consoFactureChauffage: z.number().nonnegative().nullable().optional(),
  consoFactureECS: z.number().nonnegative().nullable().optional(),
  // Pilotage d'affaire
  ficheCee: z
    .string()
    .trim()
    .max(20)
    .nullable()
    .optional()
    .transform((v) => (v ? v.toUpperCase() : v === undefined ? undefined : null)),
});

/** PATCH /api/projets/[id] — Mettre à jour un projet */
export async function PATCH(request: Request, context: RouteContext) {
  const guard = await ensureRole(MUTATION_ROLES);
  if (guard) return guard;

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }
  const result = updateProjetSchema.safeParse(body);

  if (!result.success) {
    return NextResponse.json(
      { error: "ValidationError", issues: result.error.issues },
      { status: 422 }
    );
  }

  const data = result.data;

  // Vérifier que le projet n'est pas dans la corbeille
  const existing = await prisma.projet.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, clientId: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Projet introuvable" }, { status: 404 });
  }

  // If clientId is being changed, verify the new client exists
  if (data.clientId) {
    const clientExists = await prisma.client.findFirst({
      where: { id: data.clientId, deletedAt: null },
      select: { id: true },
    });
    if (!clientExists) {
      return NextResponse.json(
        { error: "Client introuvable" },
        { status: 400 }
      );
    }
  }

  // Convert date strings to Date objects for Prisma
  const prismaData: Record<string, unknown> = { ...data };
  const clientId = data.clientId ?? existing.clientId;
  if (data.siteId) {
    const site = await chargerSiteDuClient(data.siteId, clientId);
    if (!site) {
      return NextResponse.json({ error: "Ce site n'appartient pas au client choisi." }, { status: 400 });
    }
    prismaData.adresseChantier = formaterAdresse(site);
  } else if (data.siteId === null || clientId !== existing.clientId) {
    // Site retiré, ou client changé sans nouveau site : l'ancienne adresse n'est plus valable.
    prismaData.siteId = null;
    prismaData.adresseChantier = null;
  }
  if (data.dateDebut !== undefined) {
    prismaData.dateDebut = data.dateDebut ? new Date(data.dateDebut) : null;
  }
  if (data.dateFin !== undefined) {
    prismaData.dateFin = data.dateFin ? new Date(data.dateFin) : null;
  }

  try {
    const projet = await prisma.projet.update({
      where: { id },
      data: prismaData,
      include: includeDetailRelations,
    });
    const indicateursEnergetiques = await loadIndicateursEnergetiques(id);
    return NextResponse.json({
      ...serializeProjetDetail(projet),
      indicateursEnergetiques,
    });
  } catch {
    return NextResponse.json({ error: "Projet introuvable" }, { status: 404 });
  }
}

/** DELETE /api/projets/[id] — Soft delete (corbeille) avec cascade
 * sur les enfants à soft-delete : devis, factures, aides, documents,
 * batiments, systemes, variantes. Le timestamp commun permet une
 * restauration cascade cohérente côté /api/corbeille/.../restore. */
export async function DELETE(_request: Request, context: RouteContext) {
  const guard = await ensureRole(DESTRUCTIVE_ROLES);
  if (guard) return guard;

  const { id } = await context.params;
  const now = new Date();
  try {
    await prisma.$transaction([
      prisma.projet.update({ where: { id }, data: { deletedAt: now } }),
      prisma.devis.updateMany({ where: { projetId: id, deletedAt: null }, data: { deletedAt: now } }),
      prisma.facture.updateMany({ where: { projetId: id, deletedAt: null }, data: { deletedAt: now } }),
      prisma.aide.updateMany({ where: { projetId: id, deletedAt: null }, data: { deletedAt: now } }),
      prisma.document.updateMany({ where: { projetId: id, deletedAt: null }, data: { deletedAt: now } }),
      prisma.batiment.updateMany({ where: { projetId: id, deletedAt: null }, data: { deletedAt: now } }),
      prisma.systeme.updateMany({ where: { projetId: id, deletedAt: null }, data: { deletedAt: now } }),
      prisma.variante.updateMany({ where: { projetId: id, deletedAt: null }, data: { deletedAt: now } }),
    ]);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Projet introuvable" }, { status: 404 });
  }
}
