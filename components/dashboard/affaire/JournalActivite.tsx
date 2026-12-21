"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRightLeft,
  CalendarCheck,
  Loader2,
  Mail,
  MapPin,
  MessageSquareText,
  Phone,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  ACTIVITE_TYPES,
  type ActiviteDTO,
  type ActiviteType,
  type InterlocuteurDTO,
} from "@/lib/affaires/types";
import { carteClass, champClass, dateCourte, lireErreur, relatif, titreCarteClass } from "./format";

const ICONES: Record<ActiviteType, typeof Phone> = {
  NOTE: MessageSquareText,
  APPEL: Phone,
  EMAIL: Mail,
  VISITE: MapPin,
  REUNION: Users,
  PHASE: ArrowRightLeft,
};

interface Props {
  activites: ActiviteDTO[];
  onChange: (activites: ActiviteDTO[]) => void;
  /** Rattachement des nouvelles entrées. */
  cible: { projetId: string } | { clientId: string };
  interlocuteurs?: InterlocuteurDTO[];
  /** Affiche le titre de l'affaire sur chaque ligne (journal d'un compte). */
  afficherAffaire?: boolean;
  titre?: string;
}

/** Journal d'activité : saisie rapide (appel, e-mail, note…) et fil chronologique. */
export default function JournalActivite({
  activites,
  onChange,
  cible,
  interlocuteurs = [],
  afficherAffaire = false,
  titre = "Journal",
}: Props) {
  const [type, setType] = useState<Exclude<ActiviteType, "PHASE">>("APPEL");
  const [contenu, setContenu] = useState("");
  const [interlocuteurId, setInterlocuteurId] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [suppressionId, setSuppressionId] = useState<string | null>(null);

  async function ajouter(e: React.FormEvent) {
    e.preventDefault();
    if (!contenu.trim()) {
      setErreur("Décrivez l'échange en une phrase.");
      return;
    }
    setEnvoi(true);
    setErreur(null);
    try {
      const res = await fetch("/api/activites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, contenu, interlocuteurId: interlocuteurId || null, ...cible }),
      });
      if (!res.ok) {
        setErreur(await lireErreur(res, "Impossible d'ajouter l'entrée"));
        return;
      }
      const created = (await res.json()) as ActiviteDTO;
      onChange([created, ...activites]);
      setContenu("");
    } catch {
      setErreur("Connexion impossible. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  }

  async function supprimer(id: string) {
    setSuppressionId(id);
    try {
      const res = await fetch(`/api/activites/${id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error(await lireErreur(res, "Suppression impossible"));
        return;
      }
      onChange(activites.filter((a) => a.id !== id));
    } catch {
      toast.error("Connexion impossible. Réessayez.");
    } finally {
      setSuppressionId(null);
    }
  }

  return (
    <section className={carteClass} aria-labelledby="journal-titre">
      <h2 id="journal-titre" className={cn(titreCarteClass, "mb-3")}>
        <CalendarCheck className="h-4 w-4 text-tk-text-faint" aria-hidden="true" />
        {titre}
      </h2>

      <form onSubmit={ajouter} className="space-y-2">
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Type d'échange">
          {ACTIVITE_TYPES.map((t) => {
            const Icone = ICONES[t.id];
            const actif = type === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={actif}
                onClick={() => setType(t.id)}
                className={cn(
                  "focus-ring inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[12px] transition-colors",
                  actif
                    ? "border-tk-primary/40 bg-tk-primary/10 text-tk-primary"
                    : "border-tk-border text-tk-text-muted hover:bg-tk-hover",
                )}
              >
                <Icone className="h-3.5 w-3.5" aria-hidden="true" />
                {t.label}
              </button>
            );
          })}
        </div>
        <label htmlFor="journal-contenu" className="sr-only">
          Contenu de l&apos;échange
        </label>
        <textarea
          id="journal-contenu"
          value={contenu}
          onChange={(e) => {
            setContenu(e.target.value);
            if (erreur) setErreur(null);
          }}
          rows={2}
          placeholder="Syndic rappelé : AG fixée au 12 février"
          className={cn(champClass, "h-auto resize-none py-2")}
        />
        <div className="flex items-center gap-2">
          {interlocuteurs.length > 0 && (
            <select
              value={interlocuteurId}
              onChange={(e) => setInterlocuteurId(e.target.value)}
              aria-label="Interlocuteur concerné"
              className={cn(champClass, "h-8 flex-1 text-[12px]")}
            >
              <option value="">Interlocuteur (facultatif)</option>
              {interlocuteurs.map((i) => (
                <option key={i.id} value={i.id}>
                  {[i.prenom, i.nom].filter(Boolean).join(" ")}
                  {i.role ? ` · ${i.role}` : ""}
                </option>
              ))}
            </select>
          )}
          <button
            type="submit"
            disabled={envoi}
            className="focus-ring ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg bg-tk-primary px-3 text-[12px] font-medium text-white transition-colors hover:bg-tk-primary-hover disabled:opacity-60"
          >
            {envoi && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            Ajouter
          </button>
        </div>
        {erreur && (
          <p role="alert" className="text-[12px] text-red-500">
            {erreur}
          </p>
        )}
      </form>

      {activites.length === 0 ? (
        <p className="mt-4 text-[12px] text-tk-text-faint">
          Chaque appel, e-mail ou visite noté ici reste attaché au dossier.
        </p>
      ) : (
        <ol className="mt-4 space-y-0.5">
          {activites.map((a) => {
            const Icone = ICONES[a.type];
            return (
              <li key={a.id} className="group flex gap-2.5 rounded-lg px-1.5 py-1.5 hover:bg-tk-hover/50">
                <span
                  className={cn(
                    "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                    a.type === "PHASE" ? "bg-tk-primary/10 text-tk-primary" : "bg-tk-hover text-tk-text-muted",
                  )}
                >
                  <Icone className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] leading-snug text-tk-text-secondary whitespace-pre-wrap">{a.contenu}</p>
                  <p className="mt-0.5 text-[11px] text-tk-text-faint">
                    <time dateTime={a.date} title={dateCourte(a.date)}>
                      {relatif(a.date)}
                    </time>
                    {a.interlocuteurNom && <> · {a.interlocuteurNom}</>}
                    {afficherAffaire && a.projetId && a.projetTitre && (
                      <>
                        {" · "}
                        <Link href={`/dashboard/projets/${a.projetId}`} className="hover:text-tk-primary hover:underline">
                          {a.projetTitre}
                        </Link>
                      </>
                    )}
                  </p>
                </div>
                {a.type !== "PHASE" && (
                  <button
                    type="button"
                    onClick={() => supprimer(a.id)}
                    disabled={suppressionId === a.id}
                    aria-label="Supprimer cette entrée"
                    className="focus-ring self-start rounded p-1 text-tk-text-faint opacity-0 transition-opacity hover:text-red-500 group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    {suppressionId === a.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
