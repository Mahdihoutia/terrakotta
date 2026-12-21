import { NextResponse } from "next/server";
import { READ_ROLES, ensureRole } from "@/lib/auth-helpers";
import { loadCockpit } from "@/lib/affaires/load-cockpit";
import { introuvable } from "@/lib/affaires/api";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** GET /api/projets/[id]/cockpit — Données agrégées du cockpit d'affaire */
export async function GET(_request: Request, context: RouteContext) {
  const guard = await ensureRole(READ_ROLES);
  if (guard) return guard;

  const { id } = await context.params;
  const cockpit = await loadCockpit(id);
  if (!cockpit) return introuvable("Projet");
  return NextResponse.json(cockpit);
}
