import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { DESTRUCTIVE_ROLES, ensureRole } from "@/lib/auth-helpers";
import { introuvable } from "@/lib/affaires/api";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** DELETE /api/activites/[id] — Retire une entrée du journal (suppression douce) */
export async function DELETE(_request: Request, context: RouteContext) {
  const guard = await ensureRole(DESTRUCTIVE_ROLES);
  if (guard) return guard;
  const { id } = await context.params;
  const existing = await prisma.activite.findFirst({ where: { id, deletedAt: null }, select: { type: true } });
  if (!existing) return introuvable("Activité");
  if (existing.type === "PHASE") {
    return NextResponse.json({ error: "Les changements de phase ne se suppriment pas" }, { status: 400 });
  }
  await prisma.activite.update({ where: { id }, data: { deletedAt: new Date() } });
  return NextResponse.json({ ok: true });
}
