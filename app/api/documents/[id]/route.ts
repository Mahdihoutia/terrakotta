import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { z } from "zod";
import { DESTRUCTIVE_ROLES, MUTATION_ROLES, READ_ROLES, ensureRole } from "@/lib/auth-helpers";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const updateDocumentSchema = z.object({
  titre: z.string().min(1).optional(),
  reference: z.string().min(1).optional(),
  statut: z.enum(["BROUILLON", "EN_COURS", "TERMINE", "ENVOYE"]).optional(),
  clientNom: z.string().nullable().optional(),
  donnees: z.string().nullable().optional(),
  projetId: z.string().nullable().optional(),
});

function serialize(d: {
  id: string;
  titre: string;
  reference: string;
  type: string;
  statut: string;
  clientNom: string | null;
  donnees: string | null;
  projetId: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: d.id,
    titre: d.titre,
    reference: d.reference,
    type: d.type,
    statut: d.statut,
    clientNom: d.clientNom,
    donnees: d.donnees,
    projetId: d.projetId,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

// ─── GET /api/documents/[id] ──────────────────────────────────
export async function GET(_req: NextRequest, ctx: RouteContext) {
  const guard = await ensureRole(READ_ROLES);
  if (guard) return guard;

  try {
    const { id } = await ctx.params;
    const doc = await prisma.document.findFirst({ where: { id, deletedAt: null } });
    if (!doc) {
      return NextResponse.json({ error: "Document non trouvé" }, { status: 404 });
    }
    return NextResponse.json(serialize(doc));
  } catch (err) {
    console.error("[GET /api/documents/[id]]", err);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

// ─── PATCH /api/documents/[id] ────────────────────────────────
export async function PATCH(req: NextRequest, ctx: RouteContext) {
  const guard = await ensureRole(MUTATION_ROLES);
  if (guard) return guard;

  try {
    const { id } = await ctx.params;
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
    }
    const parsed = updateDocumentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "ValidationError", issues: parsed.error.issues },
        { status: 422 }
      );
    }

    const existing = await prisma.document.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      return NextResponse.json({ error: "Document non trouvé" }, { status: 404 });
    }

    const data = parsed.data;

    // Verify projet exists if being set
    if (data.projetId) {
      const projet = await prisma.projet.findFirst({
        where: { id: data.projetId, deletedAt: null },
        select: { id: true },
      });
      if (!projet) {
        return NextResponse.json(
          { error: "Projet introuvable pour ce document" },
          { status: 400 }
        );
      }
    }

    const updateData: Record<string, unknown> = {};
    if (data.titre !== undefined) updateData.titre = data.titre;
    if (data.reference !== undefined) updateData.reference = data.reference;
    if (data.statut !== undefined) updateData.statut = data.statut;
    if (data.clientNom !== undefined) updateData.clientNom = data.clientNom;
    if (data.donnees !== undefined) updateData.donnees = data.donnees;
    if (data.projetId !== undefined) updateData.projetId = data.projetId;

    const doc = await prisma.document.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json(serialize(doc));
  } catch (err) {
    console.error("[PATCH /api/documents/[id]]", err);
    // Conflit de référence unique
    if (err && typeof err === "object" && "code" in err && (err as { code: string }).code === "P2002") {
      return NextResponse.json({ error: "Cette référence est déjà utilisée par un autre document." }, { status: 409 });
    }
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

// ─── DELETE /api/documents/[id] ───── soft delete ─────────────
export async function DELETE(_req: NextRequest, ctx: RouteContext) {
  const guard = await ensureRole(DESTRUCTIVE_ROLES);
  if (guard) return guard;

  try {
    const { id } = await ctx.params;
    const existing = await prisma.document.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      return NextResponse.json({ error: "Document non trouvé" }, { status: 404 });
    }
    await prisma.document.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/documents/[id]]", err);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
