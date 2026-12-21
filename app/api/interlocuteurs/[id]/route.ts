import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { DESTRUCTIVE_ROLES, MUTATION_ROLES, ensureRole } from "@/lib/auth-helpers";
import { erreurServeur, introuvable, parseBody } from "@/lib/affaires/api";
import { interlocuteurSchema } from "@/lib/affaires/schemas";
import { serializeInterlocuteur, videVersNull } from "@/lib/affaires/serialize";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** PATCH /api/interlocuteurs/[id] — Modifie un interlocuteur */
export async function PATCH(request: Request, context: RouteContext) {
  const guard = await ensureRole(MUTATION_ROLES);
  if (guard) return guard;
  const { id } = await context.params;

  const parsed = await parseBody(request, interlocuteurSchema.partial());
  if (!parsed.ok) return parsed.response;
  const d = parsed.data;

  const existing = await prisma.interlocuteur.findFirst({ where: { id, deletedAt: null }, select: { clientId: true } });
  if (!existing) return introuvable("Interlocuteur");

  try {
    const updated = await prisma.$transaction(async (tx) => {
      if (d.principal === true) {
        await tx.interlocuteur.updateMany({ where: { clientId: existing.clientId }, data: { principal: false } });
      }
      return tx.interlocuteur.update({
        where: { id },
        data: {
          ...(d.nom !== undefined ? { nom: d.nom } : {}),
          ...(d.prenom !== undefined ? { prenom: videVersNull(d.prenom) } : {}),
          ...(d.role !== undefined ? { role: videVersNull(d.role) } : {}),
          ...(d.email !== undefined ? { email: videVersNull(d.email) } : {}),
          ...(d.telephone !== undefined ? { telephone: videVersNull(d.telephone) } : {}),
          ...(d.notes !== undefined ? { notes: videVersNull(d.notes) } : {}),
          ...(d.principal !== undefined ? { principal: d.principal } : {}),
        },
      });
    });
    return NextResponse.json(serializeInterlocuteur(updated));
  } catch (err) {
    return erreurServeur("PATCH interlocuteurs", err, "Impossible de modifier l'interlocuteur");
  }
}

/** DELETE /api/interlocuteurs/[id] — Retire un interlocuteur (suppression douce) */
export async function DELETE(_request: Request, context: RouteContext) {
  const guard = await ensureRole(DESTRUCTIVE_ROLES);
  if (guard) return guard;
  const { id } = await context.params;
  const existing = await prisma.interlocuteur.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
  if (!existing) return introuvable("Interlocuteur");
  await prisma.interlocuteur.update({ where: { id }, data: { deletedAt: new Date(), principal: false } });
  return NextResponse.json({ ok: true });
}
