"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { JOURS_RELANCE, type SyntheseCompte } from "@/lib/affaires/synthese";
import { dateCourte, eur, relatif } from "./format";

interface Props {
  clientId: string;
}

/** Bandeau d'indicateurs de la fiche compte. */
export default function CompteSynthese({ clientId }: Props) {
  const [s, setS] = useState<SyntheseCompte | null>(null);

  useEffect(() => {
    let annule = false;
    fetch(`/api/clients/${clientId}/synthese`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<SyntheseCompte>) : null))
      .then((d) => {
        if (!annule) setS(d);
      })
      .catch(() => {});
    return () => {
      annule = true;
    };
  }, [clientId]);

  if (!s) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-busy="true" aria-label="Chargement des indicateurs">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-[68px] animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    );
  }

  const joursEchange = s.dernierEchange
    ? Math.floor((Date.now() - new Date(s.dernierEchange).getTime()) / 86_400_000)
    : null;
  const echangeAncien = joursEchange === null || joursEchange > JOURS_RELANCE;
  const actionRetard = s.prochaineAction
    ? s.prochaineAction.echeance.slice(0, 10) < new Date().toISOString().slice(0, 10)
    : false;

  const tuiles: { label: string; valeur: React.ReactNode; note?: React.ReactNode; ton?: "alerte" | "danger" }[] = [
    {
      label: "Affaires actives",
      valeur: s.affairesActives,
      note: s.affairesTotal > s.affairesActives ? `${s.affairesTotal} au total` : undefined,
    },
    { label: "CA signé HT", valeur: eur(s.caSigneHT || null) },
    {
      label: "Facturé HT",
      valeur: eur(s.caFactureHT || null),
      note: s.caSigneHT > 0 ? `${Math.round((s.caFactureHT / s.caSigneHT) * 100)} % du signé` : undefined,
    },
    {
      label: "Dernier échange",
      valeur: s.dernierEchange ? relatif(s.dernierEchange) : "Jamais",
      note: echangeAncien ? "À relancer" : dateCourte(s.dernierEchange),
      ton: echangeAncien ? "alerte" : undefined,
    },
    {
      label: "Prochaine action",
      valeur: s.prochaineAction ? (
        <Link href={`/dashboard/projets/${s.prochaineAction.projetId}`} className="block truncate hover:text-tk-primary">
          {s.prochaineAction.titre}
        </Link>
      ) : s.affairesActives > 0 ? (
        "À planifier"
      ) : (
        "—"
      ),
      note: s.prochaineAction ? `${dateCourte(s.prochaineAction.echeance)} · ${relatif(s.prochaineAction.echeance)}` : undefined,
      ton: actionRetard ? "danger" : !s.prochaineAction && s.affairesActives > 0 ? "alerte" : undefined,
    },
  ];

  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {tuiles.map((t) => (
        <div key={t.label} className="min-w-0 rounded-2xl border bg-card px-4 py-3">
          <dt className="text-[11.5px] text-muted-foreground">{t.label}</dt>
          <dd className="mt-0.5 truncate text-[15px] font-semibold tabular-nums text-foreground">{t.valeur}</dd>
          {t.note && (
            <dd
              className={cn(
                "truncate text-[11.5px]",
                t.ton === "danger"
                  ? "font-medium text-red-600 dark:text-red-400"
                  : t.ton === "alerte"
                    ? "font-medium text-amber-600 dark:text-amber-400"
                    : "text-muted-foreground",
              )}
            >
              {t.note}
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}
