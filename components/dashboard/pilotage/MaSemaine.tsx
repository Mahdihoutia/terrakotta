import Link from "next/link";
import { AlertOctagon, CalendarDays, ClipboardList, MapPin, Receipt, UserPlus } from "lucide-react";
import type { Pilotage } from "@/lib/affaires/pilotage";
import { dateCourte, relatif } from "@/components/dashboard/affaire/format";

interface Props {
  semaine: Pilotage["semaine"];
}

const JOUR_SEMAINE = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "short" });

const TYPE_RDV: Record<string, string> = {
  VISITE: "Visite",
  VISITE_TECHNIQUE: "Visite technique",
  RECEPTION_CHANTIER: "Réception de chantier",
  AUDIT_ENERGETIQUE: "Audit",
  REUNION_CHANTIER: "Réunion de chantier",
  RDV_CLIENT: "Rendez-vous client",
  REUNION: "Réunion",
  AUTRE: "Rendez-vous",
};

function cle(iso: string): string {
  return iso.slice(0, 10);
}

/** Ma semaine : actions en retard, actions des 7 prochains jours et rendez-vous terrain. */
export default function MaSemaine({ semaine }: Props) {
  const parJour = new Map<string, Pilotage["semaine"]["aVenir"]>();
  for (const a of semaine.aVenir) {
    const k = cle(a.echeance);
    parJour.set(k, [...(parJour.get(k) ?? []), a]);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* En retard */}
      <section className="card-premium p-5" aria-labelledby="retard-titre">
        <h3 id="retard-titre" className="flex items-center gap-2 text-[13px] font-semibold text-tk-text">
          <AlertOctagon className="h-4 w-4 text-red-500" aria-hidden="true" />
          En retard
          <span className="ml-auto tabular text-[12px] font-medium text-tk-text-faint">{semaine.nbEnRetard}</span>
        </h3>
        {semaine.enRetard.length === 0 ? (
          <p className="mt-3 text-[12.5px] text-tk-text-faint">Aucune action en retard.</p>
        ) : (
          <ul className="mt-3 space-y-1">
            {semaine.enRetard.map((a) => (
              <li key={a.id}>
                <Link href={`/dashboard/projets/${a.projetId}`} className="focus-ring block rounded-lg px-2 py-1.5 transition-colors hover:bg-tk-hover">
                  <p className="truncate text-[13px] text-tk-text">{a.titre}</p>
                  <p className="truncate text-[11.5px] text-tk-text-faint">
                    <span className="font-medium text-red-600 dark:text-red-400">{relatif(a.echeance)}</span> · {a.projetTitre}
                  </p>
                </Link>
              </li>
            ))}
            {semaine.nbEnRetard > semaine.enRetard.length && (
              <li className="px-2 pt-1 text-[11.5px] text-tk-text-faint">
                + {semaine.nbEnRetard - semaine.enRetard.length} autre{semaine.nbEnRetard - semaine.enRetard.length > 1 ? "s" : ""}
              </li>
            )}
          </ul>
        )}
      </section>

      {/* 7 prochains jours */}
      <section className="card-premium p-5" aria-labelledby="semaine-titre">
        <h3 id="semaine-titre" className="flex items-center gap-2 text-[13px] font-semibold text-tk-text">
          <ClipboardList className="h-4 w-4 text-tk-primary" aria-hidden="true" />
          7 prochains jours
          <span className="ml-auto tabular text-[12px] font-medium text-tk-text-faint">{semaine.aVenir.length}</span>
        </h3>
        {parJour.size === 0 ? (
          <p className="mt-3 text-[12.5px] text-tk-text-faint">
            Rien de planifié. Fixez les prochaines étapes depuis le cockpit de chaque affaire.
          </p>
        ) : (
          <ol className="mt-3 space-y-3">
            {[...parJour.entries()].map(([jour, actions]) => (
              <li key={jour}>
                <p className="px-2 text-[11px] font-medium uppercase tracking-wide text-tk-text-faint">
                  {relatif(actions[0].echeance) === "aujourd'hui" ? "Aujourd'hui" : JOUR_SEMAINE.format(new Date(jour))}
                </p>
                <ul className="mt-0.5">
                  {actions.map((a) => (
                    <li key={a.id}>
                      <Link href={`/dashboard/projets/${a.projetId}`} className="focus-ring block rounded-lg px-2 py-1 transition-colors hover:bg-tk-hover">
                        <p className="truncate text-[13px] text-tk-text">{a.titre}</p>
                        <p className="truncate text-[11.5px] text-tk-text-faint">{a.projetTitre} · {a.clientNom}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Terrain */}
      <section className="card-premium flex flex-col p-5" aria-labelledby="terrain-titre">
        <h3 id="terrain-titre" className="flex items-center gap-2 text-[13px] font-semibold text-tk-text">
          <CalendarDays className="h-4 w-4 text-emerald-500" aria-hidden="true" />
          Rendez-vous et terrain
        </h3>
        {semaine.rdv.length === 0 ? (
          <p className="mt-3 text-[12.5px] text-tk-text-faint">Aucun rendez-vous dans les 7 jours.</p>
        ) : (
          <ul className="mt-3 space-y-1">
            {semaine.rdv.map((r) => (
              <li key={r.id} className="flex gap-3 rounded-lg px-2 py-1.5">
                <div className="w-12 shrink-0 text-center">
                  <p className="text-[11px] text-tk-text-faint">{dateCourte(r.date)}</p>
                  <p className="tabular text-[12.5px] font-medium text-tk-text">{r.heureDebut}</p>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[13px] text-tk-text">{r.titre}</p>
                  <p className="truncate text-[11.5px] text-tk-text-faint">
                    {TYPE_RDV[r.type] ?? r.type}
                    {r.clientNom && <> · {r.clientNom}</>}
                    {r.lieu && (
                      <>
                        {" · "}
                        <MapPin className="inline h-3 w-3 align-[-2px]" aria-hidden="true" /> {r.lieu}
                      </>
                    )}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto flex flex-wrap gap-2 border-t border-tk-border pt-3 text-[12px]">
          <Link href="/dashboard/devis" className="focus-ring inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-tk-text-muted hover:bg-tk-hover">
            <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="tabular font-semibold text-tk-text">{semaine.devisARelancer}</span> devis à relancer
          </Link>
          <Link href="/dashboard/leads" className="focus-ring inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-tk-text-muted hover:bg-tk-hover">
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="tabular font-semibold text-tk-text">{semaine.leadsNouveaux}</span> nouveau{semaine.leadsNouveaux > 1 ? "x" : ""} lead{semaine.leadsNouveaux > 1 ? "s" : ""}
          </Link>
        </div>
      </section>
    </div>
  );
}
