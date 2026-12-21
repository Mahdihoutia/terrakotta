import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { MUTATION_ROLES, READ_ROLES, ensureRole } from "@/lib/auth-helpers";
import { erreurServeur, introuvable, parseBody } from "@/lib/affaires/api";
import { activiteSchema } from "@/lib/affaires/schemas";
import { serializeActivite } from "@/lib/affaires/serialize";

/**
 * GET /api/activites?clientId=…|projetId=…&limit=50
 * Journal d'un compte (toutes ses affaires comprises) ou d'une affaire.
 */
export async function GET(request: Request) {
  const guard = await ensureRole(READ_ROLES);
  if (guard) return guard;

  const { searchParams } = new URL(request.url);
  const clientId = searchParams.get("clientId");
  const projetId = searchParams.get("projetId");
  if (!clientId && !projetId) {
    return NextResponse.json({ error: "clientId ou projetId requis" }, { status: 400 });
  }
  const limit = Math.min(Math.max(Number(searchParams.get("limit")) || 50, 1), 200);
  const activites = await prisma.activite.findMany({
    where: {
      deletedAt: null,
      ...(projetId ? { projetId } : {}),
      ...(clientId ? { clientId } : {}),
    },
    orderBy: { date: "desc" },
    take: limit,
    include: {
      projet: { select: { titre: true } },
      interlocuteur: { select: { nom: true, prenom: true } },
    },
  });
  return NextResponse.json(activites.map(serializeActivite));
}

/** POST /api/activites — Ajoute une entrée au journal (appel, e-mail, note…) */
export async function POST(request: Request) {
  const guard = await ensureRole(MUTATION_ROLES);
  if (guard) return guard;

  const parsed = await parseBody(request, activiteSchema);
  if (!parsed.ok) return parsed.response;
  const d = parsed.data;

  // Une activité d'affaire est aussi rattachée au compte, pour son journal global.
  let clientId = d.clientId ?? null;
  if (d.projetId) {
    const projet = await prisma.projet.findFirst({
      where: { id: d.projetId, deletedAt: null },
      select: { clientId: true },
    });
    if (!projet) return introuvable("Projet");
    clientId = projet.clientId;
  } else if (clientId) {
    const client = await prisma.client.findFirst({ where: { id: clientId, deletedAt: null }, select: { id: true } });
    if (!client) return introuvable("Contact");
  }

  try {
    const created = await prisma.activite.create({
      data: {
        type: d.type,
        contenu: d.contenu,
        date: d.date ? new Date(d.date) : new Date(),
        clientId,
        projetId: d.projetId ?? null,
        interlocuteurId: d.interlocuteurId ?? null,
      },
      include: {
        projet: { select: { titre: true } },
        interlocuteur: { select: { nom: true, prenom: true } },
      },
    });
    return NextResponse.json(serializeActivite(created), { status: 201 });
  } catch (err) {
    return erreurServeur("POST /api/activites", err, "Impossible d'ajouter l'activité");
  }
}
