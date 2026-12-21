import type { EtapePipeline, PosteCee } from "@/lib/affaires/pilotage-calc";
import { eur, nombre } from "@/components/dashboard/affaire/format";

interface Props {
  pipeline: EtapePipeline[];
  portefeuille: PosteCee[];
}

const TEINTES_CEE = ["bg-slate-300 dark:bg-slate-600", "bg-sky-400", "bg-blue-500", "bg-indigo-500", "bg-emerald-500"];

/** Pipeline des affaires par phase + portefeuille CEE par étape. */
export default function PipelineAffaires({ pipeline, portefeuille }: Props) {
  const maxMontant = Math.max(1, ...pipeline.map((e) => e.montant));
  const totalAffaires = pipeline.reduce((s, e) => s + e.nombre, 0);
  const totalMontant = pipeline.filter((e) => e.phase !== "SOLDE").reduce((s, e) => s + e.montant, 0);
  const totalMwhc = portefeuille.reduce((s, p) => s + p.mwhc, 0);
  const totalCee = portefeuille.reduce((s, p) => s + p.montant, 0);

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <section className="card-premium p-5 lg:col-span-3" aria-labelledby="pipeline-titre">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h3 id="pipeline-titre" className="text-[13px] font-semibold text-tk-text">Pipeline des affaires</h3>
          <p className="text-[12px] text-tk-text-faint">
            {totalAffaires} affaire{totalAffaires > 1 ? "s" : ""} · {eur(totalMontant)} en cours (hors soldées)
          </p>
        </div>
        <ul className="mt-4 space-y-2">
          {pipeline.map((e) => (
            <li key={e.phase} className="grid grid-cols-[96px_1fr_88px] items-center gap-3 text-[12.5px]">
              <span className="truncate text-tk-text-muted">{e.label}</span>
              <span className="relative h-6 overflow-hidden rounded-md bg-tk-hover/70">
                <span
                  className={e.phase === "SOLDE" ? "absolute inset-y-0 left-0 rounded-md bg-emerald-500/70" : "absolute inset-y-0 left-0 rounded-md bg-tk-primary/80"}
                  style={{ width: `${e.montant > 0 ? Math.max(2, (e.montant / maxMontant) * 100) : 0}%` }}
                />
                <span className="absolute inset-y-0 left-2 flex items-center tabular text-[11.5px] font-medium text-tk-text">
                  {e.nombre > 0 ? e.nombre : ""}
                </span>
              </span>
              <span className="tabular text-right text-tk-text-secondary">{e.montant > 0 ? eur(e.montant) : "—"}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11.5px] text-tk-text-faint">
          Valeur = devis signé, à défaut budget prévu. Les affaires annulées sont exclues.
        </p>
      </section>

      <section className="card-premium p-5 lg:col-span-2" aria-labelledby="cee-titre">
        <h3 id="cee-titre" className="text-[13px] font-semibold text-tk-text">Portefeuille CEE</h3>
        <p className="mt-0.5 tabular text-[22px] font-semibold text-tk-text">
          {nombre(totalMwhc)} <span className="text-[13px] font-medium text-tk-text-faint">MWh cumac</span>
        </p>
        <p className="tabular text-[12px] text-tk-text-faint">{eur(totalCee)} de primes au total</p>
        {totalMwhc > 0 ? (
          <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-tk-hover" role="img" aria-label="Répartition du volume CEE par étape">
            {portefeuille.map((p, i) =>
              p.mwhc > 0 ? <span key={p.etape} className={TEINTES_CEE[i]} style={{ width: `${(p.mwhc / totalMwhc) * 100}%` }} /> : null,
            )}
          </div>
        ) : (
          <p className="mt-4 text-[12px] text-tk-text-faint">
            Chiffrez les aides CEE de vos affaires (volume et prix) pour suivre le portefeuille.
          </p>
        )}
        <dl className="mt-4 space-y-1.5">
          {portefeuille.map((p, i) => (
            <div key={p.etape} className="flex items-center gap-2 text-[12.5px]" title={p.aide}>
              <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${TEINTES_CEE[i]}`} aria-hidden="true" />
              <dt className="text-tk-text-muted">
                {p.label}
                {p.dossiers > 0 && <span className="text-tk-text-faint"> · {p.dossiers} dossier{p.dossiers > 1 ? "s" : ""}</span>}
              </dt>
              <dd className="ml-auto tabular text-tk-text-secondary">
                {p.mwhc > 0 ? `${nombre(p.mwhc)} MWhc` : "—"}
                <span className="ml-2 inline-block w-20 text-right text-tk-text-faint">{p.montant > 0 ? eur(p.montant) : ""}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
