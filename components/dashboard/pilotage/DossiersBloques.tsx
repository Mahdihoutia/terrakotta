import Link from "next/link";
import { AlertOctagon, AlertTriangle, ArrowUpRight, CheckCircle2 } from "lucide-react";
import { phaseDef } from "@/lib/affaires/phases";
import type { DossierBloque } from "@/lib/affaires/pilotage";

interface Props {
  bloques: DossierBloque[];
  total: number;
}

/** Affaires qui demandent une intervention : retard, pièce manquante, phase trop longue, dates incohérentes. */
export default function DossiersBloques({ bloques, total }: Props) {
  return (
    <section className="card-premium overflow-hidden p-0" aria-labelledby="bloques-titre">
      <div className="flex items-baseline gap-3 border-b border-tk-border px-5 py-3.5">
        <h3 id="bloques-titre" className="text-[13px] font-semibold text-tk-text">Dossiers à débloquer</h3>
        <span className="tabular text-[12px] text-tk-text-faint">{total}</span>
      </div>
      {bloques.length === 0 ? (
        <p className="flex items-center gap-2 px-5 py-6 text-[13px] text-tk-text-muted">
          <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
          Aucun dossier bloqué : toutes les affaires actives avancent.
        </p>
      ) : (
        <ul role="list">
          {bloques.map((d) => {
            const premiere = d.alertes[0];
            const Icone = premiere.niveau === "danger" ? AlertOctagon : AlertTriangle;
            return (
              <li key={d.id} className="border-b border-tk-border last:border-0">
                <Link href={`/dashboard/projets/${d.id}`} className="focus-ring group flex items-center gap-4 px-5 py-3 transition-colors hover:bg-tk-hover">
                  <Icone
                    className={premiere.niveau === "danger" ? "h-4 w-4 shrink-0 text-red-500" : "h-4 w-4 shrink-0 text-amber-500"}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-tk-text group-hover:text-tk-primary">{d.titre}</p>
                    <p className="truncate text-[11.5px] text-tk-text-faint">
                      {d.clientNom} · {phaseDef(d.phase).label} depuis {d.joursDansPhase} j
                    </p>
                  </div>
                  <ul className="hidden max-w-[50%] flex-wrap justify-end gap-1.5 md:flex">
                    {d.alertes.slice(0, 2).map((a) => (
                      <li key={a.code} className={a.niveau === "danger" ? "chip chip-danger" : "chip chip-warning"}>
                        <span className="max-w-[260px] truncate">{a.message}</span>
                      </li>
                    ))}
                    {d.alertes.length > 2 && <li className="chip">+{d.alertes.length - 2}</li>}
                  </ul>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-tk-text-faint opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
