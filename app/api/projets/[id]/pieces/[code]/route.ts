import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { MUTATION_ROLES, ensureRole } from "@/lib/auth-helpers";
import { erreurServeur, introuvable, parseBody } from "@/lib/affaires/api";
import { piecesPourFiche } from "@/lib/affaires/pieces";
import { videVersNull } from "@/lib/affaires/serialize";

interface RouteContext {
  params: Promise<{ id: string; code: string }>;
}

const schema = z.object({
  statut: z.enum(["A_FOURNIR", "RECUE", "VALIDEE", "NON_APPLICABLE"]),
  dateDocument: z
    .string()
    .nullable()
    .optional()
    .refine((v) => v == null || v === "" || !Number.isNaN(Date.parse(v)), "Date invalide"),
  commentaire: z.string().max(500).nullable().optional(),
});

/** PUT /api/projets/[id]/pieces/[code] — Met à jour une pièce du dossier CEE */
export async function PUT(request: Request, context: RouteContext) {
  const guard = await ensureRole(MUTATION_ROLES);
  if (guard) return guard;
  const { id, code } = await context.params;

  const parsed = await parseBody(request, schema);
  if (!parsed.ok) return parsed.response;

  const projet = await prisma.projet.findFirst({
    where: { id, deletedAt: null },
    select: { ficheCee: true, aides: { where: { type: "CEE", deletedAt: null }, select: { fiche: true } } },
  });
  if (!projet) return introuvable("Projet");
  const fiche = projet.ficheCee ?? projet.aides.find((a) => a.fiche)?.fiche ?? null;
  if (!piecesPourFiche(fiche).some((p) => p.code === code)) {
    return NextResponse.json({ error: "Pièce inconnue pour cette fiche" }, { status: 400 });
  }

  const { statut, dateDocument, commentaire } = parsed.data;
  const data = {
    statut,
    dateDocument: dateDocument ? new Date(dateDocument) : null,
    commentaire: videVersNull(commentaire),
  };
  try {
    const piece = await prisma.pieceDossier.upsert({
      where: { projetId_code: { projetId: id, code } },
      create: { projetId: id, code, ...data },
      update: data,
    });
    return NextResponse.json({
      code: piece.code,
      statut: piece.statut,
      dateDocument: piece.dateDocument?.toISOString() ?? null,
      commentaire: piece.commentaire,
    });
  } catch (err) {
    return erreurServeur("PUT pieces", err, "Impossible d'enregistrer la pièce");
  }
}
