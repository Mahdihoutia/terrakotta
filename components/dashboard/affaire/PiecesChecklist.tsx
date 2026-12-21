"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, Circle, FileCheck2, Loader2, MinusCircle } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { phaseDef, phaseIndex, type ProjetPhase } from "@/lib/affaires/phases";
import type { PieceEtat, PieceStatut } from "@/lib/affaires/pieces";
import { carteClass, champClass, dateCourte, lireErreur, titreCarteClass } from "./format";

const STATUTS: { id: PieceStatut; label: string }[] = [
  { id: "A_FOURNIR", label: "À fournir" },
  { id: "RECUE", label: "Reçue" },
  { id: "VALIDEE", label: "Validée" },
  { id: "NON_APPLICABLE", label: "Non applicable" },
];

interface Props {
  projetId: string;
  phase: ProjetPhase;
  ficheCee: string | null;
  pieces: PieceEtat[];
  /** Codes des pièces concernées par une incohérence de dates. */
  codesEnErreur: Set<string>;
  onSaved: () => void;
  onFicheChange: (fiche: string | null) => Promise<void>;
}

function IconeStatut({ piece, attendue }: { piece: PieceEtat; attendue: boolean }) {
  if (piece.statut === "VALIDEE" || piece.statut === "RECUE")
    return <CheckCircle2 className={cn("h-4 w-4", piece.statut === "VALIDEE" ? "text-emerald-500" : "text-emerald-400/80")} aria-hidden="true" />;
  if (piece.statut === "NON_APPLICABLE") return <MinusCircle className="h-4 w-4 text-tk-text-faint" aria-hidden="true" />;
  if (attendue) return <AlertTriangle className="h-4 w-4 text-amber-500" aria-hidden="true" />;
  return <Circle className="h-4 w-4 text-tk-text-faint" aria-hidden="true" />;
}

/** Checklist des pièces du dossier CEE, éditable ligne par ligne. */
export default function PiecesChecklist({
  projetId,
  phase,
  ficheCee,
  pieces,
  codesEnErreur,
  onSaved,
  onFicheChange,
}: Props) {
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [brouillon, setBrouillon] = useState<{ statut: PieceStatut; date: string; commentaire: string }>({
    statut: "A_FOURNIR",
    date: "",
    commentaire: "",
  });
  const [enregistrement, setEnregistrement] = useState(false);
  const [fiche, setFiche] = useState(ficheCee ?? "");
  const [editionFiche, setEditionFiche] = useState(false);

  const rang = phaseIndex(phase);
  const applicables = pieces.filter((p) => p.statut !== "NON_APPLICABLE");
  const fournies = applicables.filter((p) => p.statut === "RECUE" || p.statut === "VALIDEE").length;

  function ouvrir(p: PieceEtat) {
    if (ouvert === p.code) {
      setOuvert(null);
      return;
    }
    setOuvert(p.code);
    setBrouillon({
      statut: p.statut === "A_FOURNIR" ? "RECUE" : p.statut,
      date: p.dateDocument ? p.dateDocument.slice(0, 10) : "",
      commentaire: p.commentaire ?? "",
    });
  }

  async function enregistrer(code: string) {
    setEnregistrement(true);
    try {
      const res = await fetch(`/api/projets/${projetId}/pieces/${code}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          statut: brouillon.statut,
          dateDocument: brouillon.date || null,
          commentaire: brouillon.commentaire || null,
        }),
      });
      if (!res.ok) {
        toast.error(await lireErreur(res, "Enregistrement impossible"));
        return;
      }
      setOuvert(null);
      onSaved();
    } catch {
      toast.error("Connexion impossible. Réessayez.");
    } finally {
      setEnregistrement(false);
    }
  }

  return (
    <section className={carteClass} aria-labelledby="pieces-titre">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 id="pieces-titre" className={titreCarteClass}>
          <FileCheck2 className="h-4 w-4 text-tk-text-faint" aria-hidden="true" />
          Pièces du dossier CEE
          <span className="font-normal text-tk-text-faint">
            · {fournies} / {applicables.length}
          </span>
        </h2>
        <div className="ml-auto flex items-center gap-1.5 text-[12px]">
          {editionFiche ? (
            <form
              className="flex items-center gap-1.5"
              onSubmit={async (e) => {
                e.preventDefault();
                await onFicheChange(fiche.trim() || null);
                setEditionFiche(false);
              }}
            >
              <label htmlFor="fiche-cee" className="sr-only">
                Fiche CEE
              </label>
              <input
                id="fiche-cee"
                value={fiche}
                onChange={(e) => setFiche(e.target.value)}
                placeholder="BAR-TH-179"
                className={cn(champClass, "h-7 w-28 font-mono text-[12px] uppercase")}
                autoFocus
              />
              <button type="submit" className="focus-ring rounded-md px-2 py-1 text-tk-primary hover:bg-tk-primary/10">
                OK
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setEditionFiche(true)}
              className="focus-ring rounded-md border border-tk-border px-2 py-0.5 font-mono text-[11.5px] text-tk-text-muted hover:bg-tk-hover"
              title="Fiche CEE : détermine la liste des pièces"
            >
              {ficheCee ?? "Choisir la fiche CEE"}
            </button>
          )}
        </div>
      </div>

      <ul className="divide-y divide-tk-border/60">
        {pieces.map((p) => {
          const attendue = p.statut === "A_FOURNIR" && phaseIndex(p.phaseRequise) <= rang;
          const enErreur = codesEnErreur.has(p.code);
          const estOuvert = ouvert === p.code;
          return (
            <li key={p.code}>
              <button
                type="button"
                onClick={() => ouvrir(p)}
                aria-expanded={estOuvert}
                className="focus-ring flex w-full items-center gap-2.5 rounded-md px-1 py-2 text-left transition-colors hover:bg-tk-hover/50"
              >
                <IconeStatut piece={p} attendue={attendue} />
                <span
                  className={cn(
                    "flex-1 text-[13px]",
                    p.statut === "NON_APPLICABLE" ? "text-tk-text-faint line-through" : "text-tk-text-secondary",
                  )}
                >
                  {p.libelle}
                </span>
                {enErreur && (
                  <span className="rounded-md bg-red-500/10 px-1.5 py-0.5 text-[11px] font-medium text-red-600 dark:text-red-400">
                    Date à vérifier
                  </span>
                )}
                <span className="shrink-0 text-[11.5px] text-tk-text-faint tabular-nums">
                  {p.dateDocument
                    ? dateCourte(p.dateDocument)
                    : attendue
                      ? <span className="font-medium text-amber-600 dark:text-amber-400">À fournir</span>
                      : p.statut === "A_FOURNIR"
                        ? `Dès « ${phaseDef(p.phaseRequise).court} »`
                        : STATUTS.find((s) => s.id === p.statut)?.label}
                </span>
                <ChevronDown
                  className={cn("h-3.5 w-3.5 shrink-0 text-tk-text-faint transition-transform", estOuvert && "rotate-180")}
                  aria-hidden="true"
                />
              </button>

              {estOuvert && (
                <div className="mb-2 ml-7 space-y-2 rounded-lg border border-tk-border bg-tk-surface/60 p-3">
                  <p className="text-[11.5px] text-tk-text-muted">{p.aide}</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="text-[11px] text-tk-text-muted">
                      Statut
                      <select
                        value={brouillon.statut}
                        onChange={(e) => setBrouillon({ ...brouillon, statut: e.target.value as PieceStatut })}
                        className={cn(champClass, "mt-1 h-8")}
                      >
                        {STATUTS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {p.avecDate && (
                      <label className="text-[11px] text-tk-text-muted">
                        Date du document
                        <input
                          type="date"
                          value={brouillon.date}
                          onChange={(e) => setBrouillon({ ...brouillon, date: e.target.value })}
                          className={cn(champClass, "mt-1 h-8")}
                        />
                      </label>
                    )}
                  </div>
                  <label className="block text-[11px] text-tk-text-muted">
                    Commentaire
                    <input
                      value={brouillon.commentaire}
                      onChange={(e) => setBrouillon({ ...brouillon, commentaire: e.target.value })}
                      placeholder="Relancé l'installateur le 10/01"
                      className={cn(champClass, "mt-1 h-8")}
                    />
                  </label>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setOuvert(null)}
                      className="focus-ring h-8 rounded-lg px-3 text-[12px] text-tk-text-muted hover:bg-tk-hover"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={() => enregistrer(p.code)}
                      disabled={enregistrement}
                      className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg bg-tk-primary px-3 text-[12px] font-medium text-white hover:bg-tk-primary-hover disabled:opacity-60"
                    >
                      {enregistrement && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                      Enregistrer
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
