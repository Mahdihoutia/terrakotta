import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { MUTATION_ROLES, READ_ROLES, ensureRole } from "@/lib/auth-helpers";
import { erreurServeur, introuvable, parseBody } from "@/lib/affaires/api";
import { interlocuteurSchema } from "@/lib/affaires/schemas";
import { serializeInterlocuteur, videVersNull } from "@/lib/affaires/serialize";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** GET /api/clients/[id]/interlocuteurs — Interlocuteurs d'un compte */
export async function GET(_request: Request, context: RouteContext) {
  const guard = await ensureRole(READ_ROLES);
  if (guard) return guard;

  const { id } = await context.params;
  const list = await prisma.interlocuteur.findMany({
    where: { clientId: id, deletedAt: null },
    orderBy: [{ principal: "desc" }, { createdAt: "asc" }],
  });
  return NextResponse.json(list.map(serializeInterlocuteur));
}

/** POST /api/clients/[id]/interlocuteurs — Ajoute un interlocuteur */
export async function POST(request: Request, context: RouteContext) {
  const guard = await ensureRole(MUTATION_ROLES);
  if (guard) return guard;
  const { id } = await context.params;

  const parsed = await parseBody(request, interlocuteurSchema);
  if (!parsed.ok) return parsed.response;
  const d = parsed.data;

  const client = await prisma.client.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
  if (!client) return introuvable("Contact");

  try {
    const created = await prisma.$transaction(async (tx) => {
      const existants = await tx.interlocuteur.count({ where: { clientId: id, deletedAt: null } });
      // Le premier interlocuteur est principal d'office ; un seul principal par compte.
      const principal = d.principal ?? existants === 0;
      if (principal) {
        await tx.interlocuteur.updateMany({ where: { clientId: id }, data: { principal: false } });
      }
      return tx.interlocuteur.create({
        data: {
          clientId: id,
          nom: d.nom,
          prenom: videVersNull(d.prenom),
          role: videVersNull(d.role),
          email: videVersNull(d.email),
          telephone: videVersNull(d.telephone),
          notes: videVersNull(d.notes),
          principal,
        },
      });
    });
    return NextResponse.json(serializeInterlocuteur(created), { status: 201 });
  } catch (err) {
    return erreurServeur("POST interlocuteurs", err, "Impossible d'ajouter l'interlocuteur");
  }
}
