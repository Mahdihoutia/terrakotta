"use client";

import { useState } from "react";
import { Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AdresseSite } from "@/lib/affaires/sites";
import type { SiteDTO } from "@/lib/affaires/types";
import { champClass, lireErreur } from "./format";

interface Props {
  clientId: string;
  /** Site à modifier ; absent pour une création. */
  site?: SiteDTO;
  /** Adresse du contact, proposée en un clic à la création. */
  adresseContact?: AdresseSite | null;
  onSaved: (site: SiteDTO) => void;
  onCancel: () => void;
}

/** Saisie d'un site de chantier — utilisée dans la fiche contact et dans les projets. */
export default function SiteForm({ clientId, site, adresseContact, onSaved, onCancel }: Props) {
  const [data, setData] = useState({
    nom: site?.nom ?? "",
    adresse: site?.adresse ?? "",
    codePostal: site?.codePostal ?? "",
    ville: site?.ville ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  function modifier(patch: Partial<typeof data>) {
    setData((d) => ({ ...d, ...patch }));
    setErreur(null);
  }

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!data.adresse.trim()) {
      setErreur("Indiquez au moins l'adresse du chantier.");
      return;
    }
    if (data.codePostal.trim() && !/^\d{5}$/.test(data.codePostal.trim())) {
      setErreur("Le code postal doit contenir 5 chiffres.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(site ? `/api/sites/${site.id}` : `/api/clients/${clientId}/sites`, {
        method: site ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        setErreur(await lireErreur(res, "Enregistrement impossible"));
        return;
      }
      onSaved((await res.json()) as SiteDTO);
    } catch {
      setErreur("Connexion impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  const champ = (cle: keyof typeof data, label: string, exemple: string, classe?: string) => (
    <label className={cn("text-[11px] text-muted-foreground", classe)}>
      {label}
      <input
        type="text"
        value={data[cle]}
        placeholder={exemple}
        inputMode={cle === "codePostal" ? "numeric" : undefined}
        maxLength={cle === "codePostal" ? 5 : undefined}
        onChange={(e) => modifier({ [cle]: e.target.value })}
        className={cn(champClass, "mt-1 h-8")}
      />
    </label>
  );

  return (
    <form onSubmit={enregistrer} className="space-y-2 rounded-xl border border-tk-border bg-tk-surface/60 p-3">
      <div className="flex items-center">
        <p className="text-[12.5px] font-medium text-foreground">{site ? "Modifier le site" : "Nouveau site de chantier"}</p>
        <button
          type="button"
          aria-label="Fermer"
          onClick={onCancel}
          className="focus-ring ml-auto rounded p-1 text-muted-foreground hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-6">
        {champ("nom", "Nom du site", "Résidence Les Oliviers", "sm:col-span-6")}
        {champ("adresse", "Adresse *", "12 rue des Lilas", "sm:col-span-6")}
        {champ("codePostal", "Code postal", "69003", "sm:col-span-2")}
        {champ("ville", "Ville", "Lyon", "sm:col-span-4")}
      </div>
      {!site && adresseContact && !data.adresse && (
        <button
          type="button"
          onClick={() =>
            modifier({
              adresse: adresseContact.adresse,
              codePostal: adresseContact.codePostal ?? "",
              ville: adresseContact.ville ?? "",
            })
          }
          className="focus-ring rounded text-[12px] text-tk-primary hover:underline"
        >
          Reprendre l&apos;adresse du contact
        </button>
      )}
      {site && site.projets.length > 0 && (
        <p className="text-[11.5px] text-muted-foreground">
          L&apos;adresse sera aussi mise à jour dans {site.projets.length > 1 ? `les ${site.projets.length} projets liés` : "le projet lié"}.
        </p>
      )}
      {erreur && (
        <p role="alert" className="text-[12px] text-red-500">
          {erreur}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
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
          {site ? "Enregistrer" : "Ajouter le site"}
        </button>
      </div>
    </form>
  );
}
