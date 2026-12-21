import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { MUTATION_ROLES, ensureRole } from "@/lib/auth-helpers";
import { erreurServeur, introuvable, parseBody } from "@/lib/affaires/api";
import { intervenantSchema } from "@/lib/affaires/schemas";
import { serializeIntervenant, videVersNull } from "@/lib/affaires/serialize";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** POST /api/projets/[id]/intervenants — Ajoute un intervenant à l'affaire */
export async function POST(request: Request, context: RouteContext) {
  const guard = await ensureRole(MUTATION_ROLES);
  if (guard) return guard;
  const { id } = await context.params;

  const parsed = await parseBody(request, intervenantSchema);
  if (!parsed.ok) return parsed.response;
  const d = parsed.data;
  if (!videVersNull(d.societe) && !videVersNull(d.nom)) {
    return NextResponse.json({ error: "Renseignez une société ou un nom" }, { status: 422 });
  }

  const projet = await prisma.projet.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
  if (!projet) return introuvable("Projet");

  try {
    const created = await prisma.projetIntervenant.create({
      data: {
        projetId: id,
        role: d.role,
        societe: videVersNull(d.societe),
        nom: videVersNull(d.nom),
        email: videVersNull(d.email),
        telephone: videVersNull(d.telephone),
        reference: videVersNull(d.reference),
        notes: videVersNull(d.notes),
      },
    });
    return NextResponse.json(serializeIntervenant(created), { status: 201 });
  } catch (err) {
    return erreurServeur("POST intervenants", err, "Impossible d'ajouter l'intervenant");
  }
}
