import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { DESTRUCTIVE_ROLES, MUTATION_ROLES, ensureRole } from "@/lib/auth-helpers";
import { erreurServeur, introuvable, parseBody } from "@/lib/affaires/api";
import { siteSchema } from "@/lib/affaires/schemas";
import { includeSite, serializeSite, videVersNull } from "@/lib/affaires/serialize";
import { formaterAdresse } from "@/lib/affaires/sites";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** PATCH /api/sites/[id] — Modifie un site et répercute l'adresse sur ses projets */
export async function PATCH(request: Request, context: RouteContext) {
  const guard = await ensureRole(MUTATION_ROLES);
  if (guard) return guard;
  const { id } = await context.params;

  const parsed = await parseBody(request, siteSchema.partial());
  if (!parsed.ok) return parsed.response;
  const d = parsed.data;

  const existing = await prisma.site.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
  if (!existing) return introuvable("Site");

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const site = await tx.site.update({
        where: { id },
        data: {
          ...(d.nom !== undefined ? { nom: videVersNull(d.nom) } : {}),
          ...(d.adresse !== undefined ? { adresse: d.adresse } : {}),
          ...(d.codePostal !== undefined ? { codePostal: videVersNull(d.codePostal) } : {}),
          ...(d.ville !== undefined ? { ville: videVersNull(d.ville) } : {}),
          ...(d.notes !== undefined ? { notes: videVersNull(d.notes) } : {}),
        },
        include: includeSite,
      });
      await tx.projet.updateMany({ where: { siteId: id }, data: { adresseChantier: formaterAdresse(site) } });
      return site;
    });
    return NextResponse.json(serializeSite(updated));
  } catch (err) {
    return erreurServeur("PATCH sites", err, "Impossible de modifier le site");
  }
}

/** DELETE /api/sites/[id] — Retire un site (suppression douce). Refusé s'il porte encore des projets. */
export async function DELETE(_request: Request, context: RouteContext) {
  const guard = await ensureRole(DESTRUCTIVE_ROLES);
  if (guard) return guard;
  const { id } = await context.params;

  const existing = await prisma.site.findFirst({
    where: { id, deletedAt: null },
    select: { _count: { select: { projets: { where: { deletedAt: null } } } } },
  });
  if (!existing) return introuvable("Site");
  if (existing._count.projets > 0) {
    return NextResponse.json(
      { error: "Ce site est utilisé par un projet. Changez d'abord le site du projet." },
      { status: 409 },
    );
  }
  await prisma.site.update({ where: { id }, data: { deletedAt: new Date() } });
  return NextResponse.json({ ok: true });
}
