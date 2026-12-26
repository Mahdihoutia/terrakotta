import { z } from "zod";

const texte = (max: number) => z.string().max(max).nullable().optional();

export const intervenantSchema = z.object({
  role: z.enum(["INSTALLATEUR", "BUREAU_ETUDE", "OBLIGE", "MAITRE_OEUVRE", "SYNDIC", "GESTIONNAIRE", "AUTRE"]),
  societe: texte(200),
  nom: texte(200),
  email: z.union([z.string().email("E-mail invalide"), z.literal(""), z.null()]).optional(),
  telephone: texte(40),
  reference: texte(120),
  notes: texte(1000),
});

export const interlocuteurSchema = z.object({
  nom: z.string().trim().min(1, "Le nom est requis").max(120),
  prenom: texte(120),
  role: texte(120),
  email: z.union([z.string().email("E-mail invalide"), z.literal(""), z.null()]).optional(),
  telephone: texte(40),
  principal: z.boolean().optional(),
  notes: texte(1000),
});

export const siteSchema = z.object({
  nom: texte(150),
  adresse: z.string().trim().min(1, "L'adresse est requise").max(300),
  codePostal: z
    .union([z.string().trim().regex(/^\d{5}$/, "Code postal : 5 chiffres attendus"), z.literal(""), z.null()])
    .optional(),
  ville: texte(120),
  notes: texte(1000),
});

export const activiteSchema = z
  .object({
    type: z.enum(["NOTE", "APPEL", "EMAIL", "VISITE", "REUNION"]).default("NOTE"),
    contenu: z.string().trim().min(1, "Le contenu est requis").max(4000),
    date: z
      .string()
      .optional()
      .refine((v) => v == null || !Number.isNaN(Date.parse(v)), "Date invalide"),
    clientId: z.string().min(1).nullable().optional(),
    projetId: z.string().min(1).nullable().optional(),
    interlocuteurId: z.string().min(1).nullable().optional(),
  })
  .refine((v) => v.clientId || v.projetId, { message: "clientId ou projetId requis" });
