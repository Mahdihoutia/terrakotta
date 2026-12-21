"use client";

import { useState } from "react";
import { HardHat, Loader2, Mail, Pencil, Phone, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  INTERVENANT_ROLES,
  type InterlocuteurDTO,
  type IntervenantDTO,
  type IntervenantRole,
} from "@/lib/affaires/types";
import { carteClass, champClass, lireErreur, titreCarteClass } from "./format";

interface Props {
  projetId: string;
  intervenants: IntervenantDTO[];
  interlocuteurs: InterlocuteurDTO[];
  clientId: string;
  onChange: () => void;
}

interface Brouillon {
  role: IntervenantRole;
  societe: string;
  nom: string;
  email: string;
  telephone: string;
  reference: string;
}

const VIDE: Brouillon = { role: "INSTALLATEUR", societe: "", nom: "", email: "", telephone: "", reference: "" };

const roleLabel = (r: IntervenantRole) => INTERVENANT_ROLES.find((x) => x.id === r)?.label ?? r;

function Contacts({ email, telephone }: { email: string | null; telephone: string | null }) {
  return (
    <span className="flex shrink-0 items-center gap-0.5">
      {telephone && (
        <a href={`tel:${telephone}`} aria-label={`Appeler ${telephone}`} title={telephone} className="focus-ring rounded p-1 text-tk-text-faint hover:text-tk-primary">
          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      )}
      {email && (
        <a href={`mailto:${email}`} aria-label={`Écrire à ${email}`} title={email} className="focus-ring rounded p-1 text-tk-text-faint hover:text-tk-primary">
          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      )}
    </span>
  );
}

/** Personnes à joindre sur l'affaire : interlocuteurs du compte + intervenants externes. */
export default function IntervenantsCard({ projetId, intervenants, interlocuteurs, clientId, onChange }: Props) {
  const [edition, setEdition] = useState<{ id: string | null; data: Brouillon } | null>(null);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    if (!edition) return;
    if (!edition.data.societe.trim() && !edition.data.nom.trim()) {
      setErreur("Renseignez une société ou un nom.");
      return;
    }
    setBusy(true);
    setErreur(null);
    try {
      const res = await fetch(
        edition.id ? `/api/intervenants/${edition.id}` : `/api/projets/${projetId}/intervenants`,
        {
          method: edition.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(edition.data),
        },
      );
      if (!res.ok) {
        setErreur(await lireErreur(res, "Enregistrement impossible"));
        return;
      }
      setEdition(null);
      onChange();
    } catch {
      setErreur("Connexion impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  async function supprimer(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/intervenants/${id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error(await lireErreur(res, "Suppression impossible"));
        return;
      }
      onChange();
    } catch {
      toast.error("Connexion impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={carteClass} aria-labelledby="intervenants-titre">
      <div className="mb-2 flex items-center">
        <h2 id="intervenants-titre" className={titreCarteClass}>
          <HardHat className="h-4 w-4 text-tk-text-faint" aria-hidden="true" />
          Intervenants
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

      <ul className="space-y-0.5">
        {interlocuteurs.map((i) => (
          <li key={i.id} className="flex items-center gap-2 rounded-md px-1 py-1.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] text-tk-text-secondary">
                {[i.prenom, i.nom].filter(Boolean).join(" ")}
                {i.principal && (
                  <span className="ml-1.5 rounded bg-tk-primary/10 px-1 py-px text-[10px] font-medium text-tk-primary">Principal</span>
                )}
              </p>
              <p className="truncate text-[11px] text-tk-text-faint">{i.role ?? "Client"}</p>
            </div>
            <Contacts email={i.email} telephone={i.telephone} />
          </li>
        ))}
        {interlocuteurs.length === 0 && (
          <li className="px-1 py-1.5 text-[12px] text-tk-text-faint">
            Aucun interlocuteur sur le compte.{" "}
            <a href={`/dashboard/contacts/${clientId}`} className="text-tk-primary hover:underline">
              En ajouter
            </a>
          </li>
        )}
        {intervenants.map((i) => (
          <li key={i.id} className="group flex items-center gap-2 rounded-md px-1 py-1.5 hover:bg-tk-hover/50">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] text-tk-text-secondary">
                {i.societe ?? i.nom}
                {i.societe && i.nom && <span className="text-tk-text-faint"> · {i.nom}</span>}
              </p>
              <p className="truncate text-[11px] text-tk-text-faint">
                {roleLabel(i.role)}
                {i.reference && <> · {i.reference}</>}
              </p>
            </div>
            <Contacts email={i.email} telephone={i.telephone} />
            <span className="flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
              <button
                type="button"
                aria-label={`Modifier ${i.societe ?? i.nom ?? "l'intervenant"}`}
                onClick={() => {
                  setErreur(null);
                  setEdition({
                    id: i.id,
                    data: {
                      role: i.role,
                      societe: i.societe ?? "",
                      nom: i.nom ?? "",
                      email: i.email ?? "",
                      telephone: i.telephone ?? "",
                      reference: i.reference ?? "",
                    },
                  });
                }}
                className="focus-ring rounded p-1 text-tk-text-faint hover:text-tk-text"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Retirer ${i.societe ?? i.nom ?? "l'intervenant"}`}
                disabled={busy}
                onClick={() => supprimer(i.id)}
                className="focus-ring rounded p-1 text-tk-text-faint hover:text-red-500"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </span>
          </li>
        ))}
      </ul>

      {edition && (
        <form onSubmit={enregistrer} className="mt-3 space-y-2 rounded-lg border border-tk-border bg-tk-surface/60 p-3">
          <div className="flex items-center">
            <p className="text-[12px] font-medium text-tk-text">
              {edition.id ? "Modifier l'intervenant" : "Nouvel intervenant"}
            </p>
            <button
              type="button"
              aria-label="Fermer"
              onClick={() => setEdition(null)}
              className="focus-ring ml-auto rounded p-1 text-tk-text-faint hover:text-tk-text"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <select
            aria-label="Rôle"
            value={edition.data.role}
            onChange={(e) => setEdition({ ...edition, data: { ...edition.data, role: e.target.value as IntervenantRole } })}
            className={cn(champClass, "h-8")}
          >
            {INTERVENANT_ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
          {(
            [
              ["societe", "Société", "ThermiPro"],
              ["nom", "Contact", "Julien Martin"],
              ["telephone", "Téléphone", "06 12 34 56 78"],
              ["email", "E-mail", "contact@thermipro.fr"],
              ["reference", edition.data.role === "INSTALLATEUR" ? "N° qualification RGE" : "Référence", edition.data.role === "INSTALLATEUR" ? "QualiPAC E-12345" : ""],
            ] as const
          ).map(([cle, label, exemple]) => (
            <input
              key={cle}
              aria-label={label}
              placeholder={exemple ? `${label} · ${exemple}` : label}
              type={cle === "email" ? "email" : cle === "telephone" ? "tel" : "text"}
              value={edition.data[cle]}
              onChange={(e) => {
                setEdition({ ...edition, data: { ...edition.data, [cle]: e.target.value } });
                if (erreur) setErreur(null);
              }}
              className={cn(champClass, "h-8")}
            />
          ))}
          {erreur && (
            <p role="alert" className="text-[12px] text-red-500">
              {erreur}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="focus-ring inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-tk-primary text-[12px] font-medium text-white hover:bg-tk-primary-hover disabled:opacity-60"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            Enregistrer
          </button>
        </form>
      )}
    </section>
  );
}
