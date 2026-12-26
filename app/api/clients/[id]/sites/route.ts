import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { MUTATION_ROLES, READ_ROLES, ensureRole } from "@/lib/auth-helpers";
import { erreurServeur, introuvable, parseBody } from "@/lib/affaires/api";
import { siteSchema } from "@/lib/affaires/schemas";
import { includeSite, serializeSite, videVersNull } from "@/lib/affaires/serialize";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** GET /api/clients/[id]/sites — Sites de chantier d'un compte, avec leurs projets */
export async function GET(_request: Request, context: RouteContext) {
  const guard = await ensureRole(READ_ROLES);
  if (guard) return guard;

  const { id } = await context.params;
  const list = await prisma.site.findMany({
    where: { clientId: id, deletedAt: null },
    orderBy: { createdAt: "asc" },
    include: includeSite,
  });
  return NextResponse.json(list.map(serializeSite));
}

/** POST /api/clients/[id]/sites — Ajoute un site de chantier */
export async function POST(request: Request, context: RouteContext) {
  const guard = await ensureRole(MUTATION_ROLES);
  if (guard) return guard;
  const { id } = await context.params;

  const parsed = await parseBody(request, siteSchema);
  if (!parsed.ok) return parsed.response;
  const d = parsed.data;

  const client = await prisma.client.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
  if (!client) return introuvable("Contact");

  try {
    const created = await prisma.site.create({
      data: {
        clientId: id,
        nom: videVersNull(d.nom),
        adresse: d.adresse,
        codePostal: videVersNull(d.codePostal),
        ville: videVersNull(d.ville),
        notes: videVersNull(d.notes),
      },
      include: includeSite,
    });
    return NextResponse.json(serializeSite(created), { status: 201 });
  } catch (err) {
    return erreurServeur("POST sites", err, "Impossible d'ajouter le site");
  }
}
