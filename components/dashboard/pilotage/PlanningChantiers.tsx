import Link from "next/link";
import { phaseDef, type ProjetPhase } from "@/lib/affaires/phases";
import type { Planning } from "@/lib/affaires/pilotage-calc";
import { dateCourte } from "@/components/dashboard/affaire/format";

interface Props {
  planning: Planning;
}

function teinte(phase: ProjetPhase): string {
  if (phase === "TRAVAUX") return "bg-tk-primary";
  if (phase === "RECEPTION" || phase === "DOSSIER_CEE") return "bg-emerald-500";
  if (phase === "OFFRE_SIGNEE") return "bg-sky-400";
  return "bg-slate-400 dark:bg-slate-500";
}

const LEGENDE: { label: string; classe: string }[] = [
  { label: "Avant signature", classe: "bg-slate-400 dark:bg-slate-500" },
  { label: "Offre signée", classe: "bg-sky-400" },
  { label: "Travaux", classe: "bg-tk-primary" },
  { label: "Réception et dossier CEE", classe: "bg-emerald-500" },
];

/** Diagramme de Gantt des chantiers datés sur 6 mois. */
export default function PlanningChantiers({ planning }: Props) {
  return (
    <section className="card-premium p-5" aria-labelledby="planning-titre">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h3 id="planning-titre" className="text-[13px] font-semibold text-tk-text">Planning des chantiers</h3>
        <ul className="flex flex-wrap gap-3 text-[11.5px] text-tk-text-faint">
          {LEGENDE.map((l) => (
            <li key={l.label} className="flex items-center gap-1.5">
              <span className={`h-2 w-3 rounded-sm ${l.classe}`} aria-hidden="true" />
              {l.label}
            </li>
          ))}
        </ul>
      </div>

      {planning.barres.length === 0 ? (
        <p className="mt-4 text-[12.5px] text-tk-text-faint">
          Aucun chantier daté sur la période. Renseignez les dates de début et de fin dans la fiche de chaque affaire.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <div className="min-w-[640px]">
            <div className="grid grid-cols-[200px_1fr] gap-3">
              <span />
              <div className="relative h-5 border-b border-tk-border">
                {planning.mois.map((m) => (
                  <span
                    key={m.gauche}
                    className="absolute top-0 text-[11px] capitalize text-tk-text-faint"
                    style={{ left: `${m.gauche}%`, width: `${m.largeur}%` }}
                  >
                    <span className="pl-1.5">{m.label}</span>
                  </span>
                ))}
              </div>
            </div>
            <ul className="mt-1">
              {planning.barres.map((b) => (
                <li key={b.id} className="grid grid-cols-[200px_1fr] items-center gap-3 py-1">
                  <Link href={`/dashboard/projets/${b.id}`} className="focus-ring min-w-0 rounded">
                    <p className="truncate text-[12.5px] text-tk-text hover:text-tk-primary">{b.titre}</p>
                    <p className="truncate text-[11px] text-tk-text-faint">{b.clientNom}</p>
                  </Link>
                  <div className="relative h-6">
                    {planning.mois.map((m) => (
                      <span key={m.gauche} className="absolute inset-y-0 border-l border-tk-border/60" style={{ left: `${m.gauche}%` }} aria-hidden="true" />
                    ))}
                    <span
                      className="absolute inset-y-0 w-px bg-red-500/70"
                      style={{ left: `${planning.aujourdhui}%` }}
                      aria-hidden="true"
                    />
                    <Link
                      href={`/dashboard/projets/${b.id}`}
                      title={`${b.titre} · ${phaseDef(b.phase).label} · ${dateCourte(b.debut)} → ${dateCourte(b.fin)}`}
                      aria-label={`${b.titre}, ${phaseDef(b.phase).label}, du ${dateCourte(b.debut)} au ${dateCourte(b.fin)}`}
                      className={`focus-ring absolute inset-y-1 rounded-md ${teinte(b.phase)} opacity-90 transition-opacity hover:opacity-100 ${b.coupeAGauche ? "rounded-l-none" : ""} ${b.coupeADroite ? "rounded-r-none" : ""}`}
                      style={{ left: `${b.gauche}%`, width: `${b.largeur}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {planning.sansDates.length > 0 && (
        <p className="mt-3 border-t border-tk-border pt-3 text-[12px] text-tk-text-muted">
          <span className="font-medium text-amber-600 dark:text-amber-400">
            {planning.sansDates.length} affaire{planning.sansDates.length > 1 ? "s" : ""} signée{planning.sansDates.length > 1 ? "s" : ""} sans dates de chantier :
          </span>{" "}
          {planning.sansDates.slice(0, 4).map((s, i) => (
            <span key={s.id}>
              {i > 0 && ", "}
              <Link href={`/dashboard/projets/${s.id}`} className="hover:text-tk-primary hover:underline">
                {s.titre}
              </Link>
            </span>
          ))}
          {planning.sansDates.length > 4 && ` et ${planning.sansDates.length - 4} autres`}
        </p>
      )}
    </section>
  );
}
