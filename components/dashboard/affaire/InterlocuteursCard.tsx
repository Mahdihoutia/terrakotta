"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Mail, Pencil, Phone, Plus, Star, Trash2, Users, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { InterlocuteurDTO } from "@/lib/affaires/types";
import { champClass, lireErreur } from "./format";

interface Props {
  clientId: string;
  /** Prévenu à chaque changement, pour réutiliser la liste ailleurs (journal). */
  onLoaded?: (list: InterlocuteurDTO[]) => void;
}

interface Brouillon {
  prenom: string;
  nom: string;
  role: string;
  email: string;
  telephone: string;
}

const VIDE: Brouillon = { prenom: "", nom: "", role: "", email: "", telephone: "" };

const ROLES_SUGGERES = [
  "Syndic",
  "Gestionnaire de copropriété",
  "Président du conseil syndical",
  "Responsable technique",
  "Directeur financier",
  "Élu",
  "Responsable patrimoine",
];

function initiales(i: InterlocuteurDTO): string {
  return [i.prenom?.[0], i.nom[0]].filter(Boolean).join("").toUpperCase();
}

/** Les personnes d'un compte (syndic, gestionnaire, élu…), avec un interlocuteur principal. */
export default function InterlocuteursCard({ clientId, onLoaded }: Props) {
  const [list, setList] = useState<InterlocuteurDTO[] | null>(null);
  const [edition, setEdition] = useState<{ id: string | null; data: Brouillon } | null>(null);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const charger = useCallback(async () => {
    try {
      const res = await fetch(`/api/clients/${clientId}/interlocuteurs`, { cache: "no-store" });
      const data = res.ok ? ((await res.json()) as InterlocuteurDTO[]) : [];
      setList(data);
      onLoaded?.(data);
    } catch {
      setList([]);
    }
  }, [clientId, onLoaded]);

  useEffect(() => {
    void charger();
  }, [charger]);

  async function envoyer(url: string, method: string, body: unknown, defaut: string): Promise<boolean> {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!res.ok) {
        const msg = await lireErreur(res, defaut);
        if (edition) setErreur(msg);
        else toast.error(msg);
        return false;
      }
      await charger();
      return true;
    } catch {
      toast.error("Connexion impossible. Réessayez.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    if (!edition) return;
    if (!edition.data.nom.trim()) {
      setErreur("Le nom est requis.");
      return;
    }
    const ok = await envoyer(
      edition.id ? `/api/interlocuteurs/${edition.id}` : `/api/clients/${clientId}/interlocuteurs`,
      edition.id ? "PATCH" : "POST",
      edition.data,
      "Enregistrement impossible",
    );
    if (ok) setEdition(null);
  }

  return (
    <section className="rounded-2xl border bg-card p-6" aria-labelledby="interlocuteurs-titre">
      <div className="mb-4 flex items-center">
        <h2 id="interlocuteurs-titre" className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Users className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          Interlocuteurs
          {list && list.length > 0 && <span className="font-normal text-muted-foreground">· {list.length}</span>}
        </h2>
        {!edition && (
          <button
            type="button"
            onClick={() => {
              setErreur(null);
              setEdition({ id: null, data: VIDE });
            }}
            className="focus-ring ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] text-tk-primary hover:bg-tk-primary/10"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Ajouter
          </button>
        )}
      </div>

      {list === null ? (
        <div className="space-y-2" aria-busy="true">
          <div className="h-12 animate-pulse rounded-lg bg-muted" />
          <div className="h-12 animate-pulse rounded-lg bg-muted" />
        </div>
      ) : list.length === 0 && !edition ? (
        <p className="text-sm text-muted-foreground">
          Ajoutez les personnes à joindre sur ce compte : syndic, gestionnaire, président du conseil syndical…
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {list.map((i) => (
            <li key={i.id} className="group flex items-start gap-3 rounded-xl border border-tk-border/70 p-3">
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold",
                  i.principal ? "bg-tk-primary/15 text-tk-primary" : "bg-muted text-muted-foreground",
                )}
                aria-hidden="true"
              >
                {initiales(i)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-foreground">
                  {[i.prenom, i.nom].filter(Boolean).join(" ")}
                </p>
                <p className="truncate text-[12px] text-muted-foreground">
                  {i.role ?? "Rôle non précisé"}
                  {i.principal && <span className="text-tk-primary"> · Principal</span>}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px]">
                  {i.telephone && (
                    <a href={`tel:${i.telephone}`} className="inline-flex items-center gap-1 text-muted-foreground hover:text-tk-primary">
                      <Phone className="h-3 w-3" aria-hidden="true" />
                      {i.telephone}
                    </a>
                  )}
                  {i.email && (
                    <a href={`mailto:${i.email}`} className="inline-flex min-w-0 items-center gap-1 text-muted-foreground hover:text-tk-primary">
                      <Mail className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{i.email}</span>
                    </a>
                  )}
                </div>
              </div>
              <span className="flex flex-col opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                {!i.principal && (
                  <button
                    type="button"
                    aria-label={`Définir ${i.nom} comme interlocuteur principal`}
                    title="Définir comme principal"
                    disabled={busy}
                    onClick={() => void envoyer(`/api/interlocuteurs/${i.id}`, "PATCH", { principal: true }, "Mise à jour impossible")}
                    className="focus-ring rounded p-1 text-muted-foreground hover:text-tk-primary"
                  >
                    <Star className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Modifier ${i.nom}`}
                  onClick={() => {
                    setErreur(null);
                    setEdition({
                      id: i.id,
                      data: {
                        prenom: i.prenom ?? "",
                        nom: i.nom,
                        role: i.role ?? "",
                        email: i.email ?? "",
                        telephone: i.telephone ?? "",
                      },
                    });
                  }}
                  className="focus-ring rounded p-1 text-muted-foreground hover:text-foreground"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Retirer ${i.nom}`}
                  disabled={busy}
                  onClick={() => void envoyer(`/api/interlocuteurs/${i.id}`, "DELETE", undefined, "Suppression impossible")}
                  className="focus-ring rounded p-1 text-muted-foreground hover:text-red-500"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {edition && (
        <form onSubmit={enregistrer} className="mt-3 space-y-2 rounded-xl border border-tk-border bg-tk-surface/60 p-3">
          <div className="flex items-center">
            <p className="text-[12.5px] font-medium text-foreground">
              {edition.id ? "Modifier l'interlocuteur" : "Nouvel interlocuteur"}
            </p>
            <button
              type="button"
              aria-label="Fermer"
              onClick={() => setEdition(null)}
              className="focus-ring ml-auto rounded p-1 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ["prenom", "Prénom", "Claire"],
                ["nom", "Nom *", "Durand"],
                ["telephone", "Téléphone", "06 12 34 56 78"],
                ["email", "E-mail", "c.durand@syndic.fr"],
              ] as const
            ).map(([cle, label, exemple]) => (
              <label key={cle} className="text-[11px] text-muted-foreground">
                {label}
                <input
                  type={cle === "email" ? "email" : cle === "telephone" ? "tel" : "text"}
                  value={edition.data[cle]}
                  placeholder={exemple}
                  onChange={(e) => {
                    setEdition({ ...edition, data: { ...edition.data, [cle]: e.target.value } });
                    if (erreur) setErreur(null);
                  }}
                  className={cn(champClass, "mt-1 h-8")}
                />
              </label>
            ))}
            <label className="text-[11px] text-muted-foreground sm:col-span-2">
              Rôle
              <input
                list="roles-interlocuteur"
                value={edition.data.role}
                placeholder="Président du conseil syndical"
                onChange={(e) => setEdition({ ...edition, data: { ...edition.data, role: e.target.value } })}
                className={cn(champClass, "mt-1 h-8")}
              />
              <datalist id="roles-interlocuteur">
                {ROLES_SUGGERES.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </label>
          </div>
          {erreur && (
            <p role="alert" className="text-[12px] text-red-500">
              {erreur}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEdition(null)}
              className="focus-ring h-8 rounded-lg px-3 text-[12px] text-muted-foreground hover:bg-tk-hover"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={busy}
              className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg bg-tk-primary px-3 text-[12px] font-medium text-white hover:bg-tk-primary-hover disabled:opacity-60"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              Enregistrer
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
