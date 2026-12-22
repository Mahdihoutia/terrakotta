import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { z } from "zod";
import { MUTATION_ROLES, READ_ROLES, ensureRole } from "@/lib/auth-helpers";

const createDocumentSchema = z.object({
  titre: z.string().min(1, "Le titre est requis"),
  reference: z.string().min(1, "La référence est requise"),
  type: z.enum(["RAPPORT_VISITE", "NOTE_DIMENSIONNEMENT", "DEVIS", "AUDIT", "BILAN_THERMIQUE"]),
  statut: z.enum(["BROUILLON", "EN_COURS", "TERMINE", "ENVOYE"]).optional(),
  clientNom: z.string().nullable().optional(),
  donnees: z.string().nullable().optional(),
  projetId: z.string().nullable().optional(),
});

// ─── GET /api/documents ────────────────────────────────────────
export async function GET(req: NextRequest) {
  const guard = await ensureRole(READ_ROLES);
  if (guard) return guard;

  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");
    const statut = searchParams.get("statut");

    const where: Record<string, unknown> = { deletedAt: null };
    if (type) where.type = type;
    if (statut) where.statut = statut;

    const documents = await prisma.document.findMany({
      where,
      orderBy: { updatedAt: "desc" },
    });

    return NextResponse.json(
      documents.map((d) => ({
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
      }))
    );
  } catch (err) {
    console.error("[GET /api/documents]", err);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

// ─── POST /api/documents ───────────────────────────────────────
export async function POST(req: NextRequest) {
  const guard = await ensureRole(MUTATION_ROLES);
  if (guard) return guard;

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
    }
    const parsed = createDocumentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "ValidationError", issues: parsed.error.issues },
        { status: 422 }
      );
    }

    const data = parsed.data;

    // Check unique reference
    const existing = await prisma.document.findUnique({ where: { reference: data.reference } });
    if (existing) {
      return NextResponse.json({ error: "Un document avec cette référence existe déjà" }, { status: 409 });
    }

    // Verify projet exists if provided
    if (data.projetId) {
      const projet = await prisma.projet.findUnique({
        where: { id: data.projetId },
        select: { id: true },
      });
      if (!projet) {
        return NextResponse.json(
          { error: "Projet introuvable pour ce document" },
          { status: 400 }
        );
      }
    }

    const doc = await prisma.document.create({
      data: {
        titre: data.titre,
        reference: data.reference,
        type: data.type,
        statut: data.statut ?? "BROUILLON",
        clientNom: data.clientNom ?? null,
        donnees: data.donnees ?? null,
        projetId: data.projetId ?? null,
      },
    });

    return NextResponse.json({
      id: doc.id,
      titre: doc.titre,
      reference: doc.reference,
      type: doc.type,
      statut: doc.statut,
      clientNom: doc.clientNom,
      donnees: doc.donnees,
      projetId: doc.projetId,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/documents]", err);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
