"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { FolderPlus, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { phaseDef } from "@/lib/affaires/phases";
import { formaterAdresse, type AdresseSite } from "@/lib/affaires/sites";
import type { SiteDTO } from "@/lib/affaires/types";
import { lireErreur } from "./format";
import SiteForm from "./SiteForm";

interface Props {
  clientId: string;
  adresseContact?: AdresseSite | null;
}

/** Les sites de chantier d'un compte et les projets menés sur chacun. */
export default function SitesCard({ clientId, adresseContact }: Props) {
  const [sites, setSites] = useState<SiteDTO[] | null>(null);
  const [erreur, setErreur] = useState(false);
  const [edition, setEdition] = useState<string | null>(null); // id du site, ou "nouveau"
  const [busyId, setBusyId] = useState<string | null>(null);

  const charger = useCallback(async () => {
    setErreur(false);
    try {
      const res = await fetch(`/api/clients/${clientId}/sites`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      setSites((await res.json()) as SiteDTO[]);
    } catch {
      setErreur(true);
    }
  }, [clientId]);

  useEffect(() => {
    void charger();
  }, [charger]);

  function surEnregistre(site: SiteDTO) {
    setSites((l) => {
      const list = l ?? [];
      return list.some((s) => s.id === site.id) ? list.map((s) => (s.id === site.id ? site : s)) : [...list, site];
    });
    setEdition(null);
    toast.success("Site enregistré");
  }

  async function retirer(site: SiteDTO) {
    if (!confirm(`Retirer le site « ${site.nom ?? formaterAdresse(site)} » ?`)) return;
    setBusyId(site.id);
    try {
      const res = await fetch(`/api/sites/${site.id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error(await lireErreur(res, "Suppression impossible"));
        return;
      }
      setSites((l) => (l ?? []).filter((s) => s.id !== site.id));
    } catch {
      toast.error("Connexion impossible. Réessayez.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="rounded-2xl border bg-card p-6" aria-labelledby="sites-titre">
      <div className="mb-4 flex items-center">
        <h2 id="sites-titre" className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <MapPin className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          Sites de chantier
          {sites && sites.length > 0 && <span className="font-normal text-muted-foreground">· {sites.length}</span>}
        </h2>
        {edition !== "nouveau" && (
          <button
            type="button"
            onClick={() => setEdition("nouveau")}
            className="focus-ring ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] text-tk-primary hover:bg-tk-primary/10"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Ajouter un site
          </button>
        )}
      </div>

      {erreur ? (
        <p role="alert" className="text-sm text-muted-foreground">
          Les sites n&apos;ont pas pu être chargés.{" "}
          <button type="button" onClick={() => void charger()} className="focus-ring rounded text-tk-primary hover:underline">
            Réessayer
          </button>
        </p>
      ) : sites === null ? (
        <div className="space-y-2" aria-busy="true">
          <div className="h-14 animate-pulse rounded-xl bg-muted" />
          <div className="h-14 animate-pulse rounded-xl bg-muted" />
        </div>
      ) : sites.length === 0 && edition !== "nouveau" ? (
        <p className="text-sm text-muted-foreground">
          Ajoutez les adresses où vous intervenez pour ce client. Vous les choisirez ensuite à la création d&apos;un projet.
        </p>
      ) : (
        <ul className="space-y-2">
          {sites.map((s) =>
            edition === s.id ? (
              <li key={s.id}>
                <SiteForm clientId={clientId} site={s} onSaved={surEnregistre} onCancel={() => setEdition(null)} />
              </li>
            ) : (
              <li key={s.id} className="flex items-start gap-3 rounded-xl border border-tk-border/70 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-foreground">{s.nom ?? formaterAdresse(s)}</p>
                  {s.nom && <p className="truncate text-[12px] text-muted-foreground">{formaterAdresse(s)}</p>}
                  {s.projets.length > 0 ? (
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {s.projets.map((p) => (
                        <li key={p.id} className="max-w-full">
                          <Link
                            href={`/dashboard/projets/${p.id}`}
                            className="focus-ring inline-flex max-w-full items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-[11.5px] text-foreground hover:text-tk-primary"
                          >
                            <span className="truncate">{p.titre}</span>
                            <span className="shrink-0 text-muted-foreground">
                              {p.statut === "ANNULE" ? "Annulé" : p.statut === "EN_PAUSE" ? "En pause" : phaseDef(p.phase).court}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-[11.5px] text-muted-foreground">Aucun projet sur ce site</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <Link
                    href={`/dashboard/projets?nouveau=1&clientId=${clientId}&siteId=${s.id}`}
                    aria-label={`Créer un projet sur ${s.nom ?? s.adresse}`}
                    title="Créer un projet sur ce site"
                    className="focus-ring rounded p-1.5 text-muted-foreground hover:bg-tk-hover hover:text-tk-primary"
                  >
                    <FolderPlus className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    aria-label={`Modifier ${s.nom ?? s.adresse}`}
                    title="Modifier"
                    onClick={() => setEdition(s.id)}
                    className="focus-ring rounded p-1.5 text-muted-foreground hover:bg-tk-hover hover:text-foreground"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  {s.projets.length === 0 && (
                    <button
                      type="button"
                      aria-label={`Retirer ${s.nom ?? s.adresse}`}
                      title="Retirer"
                      disabled={busyId === s.id}
                      onClick={() => void retirer(s)}
                      className="focus-ring rounded p-1.5 text-muted-foreground hover:bg-tk-hover hover:text-red-500 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </li>
            ),
          )}
        </ul>
      )}

      {edition === "nouveau" && (
        <div className="mt-2">
          <SiteForm
            clientId={clientId}
            adresseContact={adresseContact}
            onSaved={surEnregistre}
            onCancel={() => setEdition(null)}
          />
        </div>
      )}
    </section>
  );
}
