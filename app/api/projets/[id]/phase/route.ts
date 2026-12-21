import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { MUTATION_ROLES, ensureRole } from "@/lib/auth-helpers";
import { erreurServeur, introuvable, parseBody } from "@/lib/affaires/api";
import { PHASE_IDS, phaseDef, type ProjetPhase } from "@/lib/affaires/phases";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const schema = z.object({
  phase: z.enum(PHASE_IDS as [ProjetPhase, ...ProjetPhase[]]),
  /** Crée les jalons types de la nouvelle phase. */
  creerJalons: z.boolean().optional().default(false),
});

/**
 * PATCH /api/projets/[id]/phase — Change la phase d'une affaire.
 * Trace le changement dans le journal et, sur demande, crée les jalons types.
 */
export async function PATCH(request: Request, context: RouteContext) {
  const guard = await ensureRole(MUTATION_ROLES);
  if (guard) return guard;
  const { id } = await context.params;

  const parsed = await parseBody(request, schema);
  if (!parsed.ok) return parsed.response;
  const { phase, creerJalons } = parsed.data;

  const projet = await prisma.projet.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, phase: true, clientId: true, statut: true },
  });
  if (!projet) return introuvable("Projet");
  if (projet.phase === phase && !creerJalons) {
    return NextResponse.json({ phase, jalonsCrees: 0 });
  }

  const def = phaseDef(phase);
  const maintenant = new Date();
  try {
    const jalonsCrees = await prisma.$transaction(async (tx) => {
      if (projet.phase !== phase) {
        await tx.projet.update({
          where: { id },
          data: {
            phase,
            phaseDepuis: maintenant,
            // Une affaire soldée est terminée ; une affaire relancée repasse « en cours ».
            ...(phase === "SOLDE"
              ? { statut: "TERMINE" as const }
              : projet.statut === "EN_ATTENTE" || projet.statut === "TERMINE"
                ? { statut: "EN_COURS" as const }
                : {}),
          },
        });
        await tx.activite.create({
          data: {
            type: "PHASE",
            contenu: `Phase « ${def.label} » démarrée (depuis « ${phaseDef(projet.phase).label} »)`,
            projetId: id,
            clientId: projet.clientId,
            date: maintenant,
          },
        });
      }
      if (!creerJalons || def.jalons.length === 0) return 0;
      const existants = await tx.jalon.findMany({
        where: { projetId: id, phase },
        select: { titre: true },
      });
      const deja = new Set(existants.map((j) => j.titre));
      const aCreer = def.jalons.filter((j) => !deja.has(j.titre));
      if (aCreer.length === 0) return 0;
      await tx.jalon.createMany({
        data: aCreer.map((j) => ({
          projetId: id,
          titre: j.titre,
          phase,
          echeance: new Date(maintenant.getTime() + j.delaiJours * 86_400_000),
        })),
      });
      return aCreer.length;
    });
    return NextResponse.json({ phase, jalonsCrees });
  } catch (err) {
    return erreurServeur("PATCH /api/projets/[id]/phase", err, "Impossible de changer la phase");
  }
}
