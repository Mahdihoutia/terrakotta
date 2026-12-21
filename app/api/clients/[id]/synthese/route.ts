import { NextResponse } from "next/server";
import { READ_ROLES, ensureRole } from "@/lib/auth-helpers";
import { prisma } from "@/lib/db";
import { introuvable } from "@/lib/affaires/api";
import { SYNTHESE_VIDE, loadSyntheseComptes } from "@/lib/affaires/synthese-comptes";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** GET /api/clients/[id]/synthese — Indicateurs de pilotage d'un compte */
export async function GET(_request: Request, context: RouteContext) {
  const guard = await ensureRole(READ_ROLES);
  if (guard) return guard;

  const { id } = await context.params;
  const client = await prisma.client.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
  if (!client) return introuvable("Contact");
  const map = await loadSyntheseComptes([id]);
  return NextResponse.json(map.get(id) ?? SYNTHESE_VIDE);
}
