"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { formaterAdresse, type AdresseSite } from "@/lib/affaires/sites";
import type { SiteDTO } from "@/lib/affaires/types";
import SiteForm from "./SiteForm";

interface Props {
  /** Vide tant qu'aucun client n'est choisi. */
  clientId: string;
  value: string | null;
  onChange: (siteId: string | null) => void;
  adresseContact?: AdresseSite | null;
  /** Sélectionne d'office le site quand le client n'en a qu'un (création). */
  autoSelection?: boolean;
}

interface Charge {
  clientId: string;
  sites: SiteDTO[];
  erreur: boolean;
}

/** Choix du site de chantier parmi ceux du client, avec ajout sur place. */
export default function SitePicker({ clientId, value, onChange, adresseContact, autoSelection }: Props) {
  const [charge, setCharge] = useState<Charge | null>(null);
  const [ajoutPour, setAjoutPour] = useState<string | null>(null);
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    if (!clientId) return;
    let annule = false;
    fetch(`/api/clients/${clientId}/sites`, { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json() as Promise<SiteDTO[]>;
      })
      .then((sites) => {
        if (annule) return;
        setCharge({ clientId, sites, erreur: false });
        if (autoSelection && !value && sites.length === 1) onChange(sites[0].id);
      })
      .catch(() => {
        if (!annule) setCharge({ clientId, sites: [], erreur: true });
      });
    return () => {
      annule = true;
    };
    // Rechargé au changement de client seulement : `value` et `onChange` varient à chaque choix.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, essai]);

  if (!clientId) {
    return (
      <p className="rounded-xl border border-dashed border-tk-border px-3 py-3 text-[12.5px] text-tk-text-faint">
        Choisissez d&apos;abord un client pour voir ses sites.
      </p>
    );
  }
  if (charge?.clientId !== clientId) {
    return <div className="h-14 animate-pulse rounded-xl bg-muted" aria-busy="true" aria-label="Chargement des sites" />;
  }
  if (charge.erreur) {
    return (
      <p role="alert" className="text-[12.5px] text-tk-text-muted">
        Les sites n&apos;ont pas pu être chargés.{" "}
        <button type="button" onClick={() => setEssai((n) => n + 1)} className="focus-ring rounded text-tk-primary hover:underline">
          Réessayer
        </button>
      </p>
    );
  }

  const ajout = ajoutPour === clientId;
  const options: { id: string | null; titre: string; detail: string | null }[] = [
    ...charge.sites.map((s) => ({
      id: s.id,
      titre: s.nom ?? formaterAdresse(s),
      detail: s.nom ? formaterAdresse(s) : null,
    })),
    { id: null, titre: "À préciser plus tard", detail: null },
  ];

  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label="Site de chantier" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {options.map((o) => {
          const choisi = value === o.id;
          return (
            <label
              key={o.id ?? "aucun"}
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 transition-colors focus-within:ring-2 focus-within:ring-tk-primary/40",
                choisi ? "border-tk-primary bg-tk-primary/5" : "border-tk-border bg-tk-surface hover:bg-tk-hover",
              )}
            >
              <input
                type="radio"
                name={`site-${clientId}`}
                checked={choisi}
                onChange={() => onChange(o.id)}
                className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--tk-primary)]"
              />
              <span className="min-w-0">
                <span className={cn("block truncate text-[13px]", o.id ? "font-medium text-tk-text" : "text-tk-text-muted")}>{o.titre}</span>
                {o.detail && <span className="block truncate text-[11.5px] text-tk-text-faint">{o.detail}</span>}
              </span>
            </label>
          );
        })}
      </div>
      {ajout ? (
        <SiteForm
          clientId={clientId}
          adresseContact={adresseContact}
          onSaved={(site) => {
            setCharge({ ...charge, sites: [...charge.sites, site] });
            setAjoutPour(null);
            onChange(site.id);
          }}
          onCancel={() => setAjoutPour(null)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setAjoutPour(clientId)}
          className="focus-ring inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] text-tk-primary hover:bg-tk-primary/10"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Ajouter une adresse pour ce client
        </button>
      )}
    </div>
  );
}
