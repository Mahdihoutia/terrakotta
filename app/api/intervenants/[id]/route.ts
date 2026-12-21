import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { DESTRUCTIVE_ROLES, MUTATION_ROLES, ensureRole } from "@/lib/auth-helpers";
import { erreurServeur, introuvable, parseBody } from "@/lib/affaires/api";
import { intervenantSchema } from "@/lib/affaires/schemas";
import { serializeIntervenant, videVersNull } from "@/lib/affaires/serialize";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** PATCH /api/intervenants/[id] — Modifie un intervenant */
export async function PATCH(request: Request, context: RouteContext) {
  const guard = await ensureRole(MUTATION_ROLES);
  if (guard) return guard;
  const { id } = await context.params;

  const parsed = await parseBody(request, intervenantSchema.partial());
  if (!parsed.ok) return parsed.response;
  const d = parsed.data;

  const existing = await prisma.projetIntervenant.findUnique({ where: { id }, select: { id: true } });
  if (!existing) return introuvable("Intervenant");

  try {
    const updated = await prisma.projetIntervenant.update({
      where: { id },
      data: {
        ...(d.role !== undefined ? { role: d.role } : {}),
        ...(d.societe !== undefined ? { societe: videVersNull(d.societe) } : {}),
        ...(d.nom !== undefined ? { nom: videVersNull(d.nom) } : {}),
        ...(d.email !== undefined ? { email: videVersNull(d.email) } : {}),
        ...(d.telephone !== undefined ? { telephone: videVersNull(d.telephone) } : {}),
        ...(d.reference !== undefined ? { reference: videVersNull(d.reference) } : {}),
        ...(d.notes !== undefined ? { notes: videVersNull(d.notes) } : {}),
      },
    });
    return NextResponse.json(serializeIntervenant(updated));
  } catch (err) {
    return erreurServeur("PATCH intervenants", err, "Impossible de modifier l'intervenant");
  }
}

/** DELETE /api/intervenants/[id] — Retire un intervenant de l'affaire */
export async function DELETE(_request: Request, context: RouteContext) {
  const guard = await ensureRole(DESTRUCTIVE_ROLES);
  if (guard) return guard;
  const { id } = await context.params;
  const existing = await prisma.projetIntervenant.findUnique({ where: { id }, select: { id: true } });
  if (!existing) return introuvable("Intervenant");
  await prisma.projetIntervenant.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
