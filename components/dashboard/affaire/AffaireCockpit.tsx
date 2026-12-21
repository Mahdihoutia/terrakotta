"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CalendarClock,
  Check,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  Target,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PHASES, phaseDef, phaseIndex, type ProjetPhase } from "@/lib/affaires/phases";
import { REGLES_DATES } from "@/lib/affaires/pieces";
import type { Alerte } from "@/lib/affaires/cockpit";
import type { ActiviteDTO, CockpitDTO } from "@/lib/affaires/types";
import IntervenantsCard from "./IntervenantsCard";
import JournalActivite from "./JournalActivite";
import PiecesChecklist from "./PiecesChecklist";
import {
  aujourdhuiIso,
  carteClass,
  champClass,
  dateCourte,
  eur,
  lireErreur,
  nombre,
  relatif,
  titreCarteClass,
} from "./format";

interface Props {
  projetId: string;
  /** Change quand la page modifie les jalons : le cockpit se recharge. */
  jalonsVersion: string;
  /** Appelé quand le cockpit modifie les jalons, pour que la page se resynchronise. */
  onJalonsChange: () => void;
}

const ALERTE_STYLE: Record<Alerte["niveau"], { classe: string; Icone: typeof Info }> = {
  danger: { classe: "border-red-500/25 bg-red-500/[0.07] text-red-700 dark:text-red-300", Icone: AlertOctagon },
  warning: { classe: "border-amber-500/25 bg-amber-500/[0.07] text-amber-800 dark:text-amber-300", Icone: AlertTriangle },
  info: { classe: "border-tk-border bg-tk-hover/60 text-tk-text-muted", Icone: Info },
};

function Squelette() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement du cockpit">
      <div className="h-[88px] animate-pulse rounded-2xl bg-tk-hover/70" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="h-32 animate-pulse rounded-2xl bg-tk-hover/70" />
          <div className="h-64 animate-pulse rounded-2xl bg-tk-hover/70" />
        </div>
        <div className="space-y-4">
          <div className="h-40 animate-pulse rounded-2xl bg-tk-hover/70" />
          <div className="h-40 animate-pulse rounded-2xl bg-tk-hover/70" />
        </div>
      </div>
    </div>
  );
}

/**
 * Cockpit d'affaire : où en est le dossier, ce qu'il faut faire ensuite,
 * ce qui bloque, l'argent en jeu et les personnes à joindre.
 */
export default function AffaireCockpit({ projetId, jalonsVersion, onJalonsChange }: Props) {
  const [data, setData] = useState<CockpitDTO | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [phaseCible, setPhaseCible] = useState<ProjetPhase | null>(null);
  const [creerJalons, setCreerJalons] = useState(true);
  const [changementPhase, setChangementPhase] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [nouvelleAction, setNouvelleAction] = useState<{ titre: string; date: string } | null>(null);

  const charger = useCallback(async () => {
    try {
      const res = await fetch(`/api/projets/${projetId}/cockpit`, { cache: "no-store" });
      if (!res.ok) {
        setErreur(await lireErreur(res, "Chargement impossible"));
        return;
      }
      setData((await res.json()) as CockpitDTO);
      setErreur(null);
    } catch {
      setErreur("Connexion impossible.");
    }
  }, [projetId]);

  useEffect(() => {
    void charger();
  }, [charger, jalonsVersion]);

  const codesEnErreur = useMemo(() => {
    const set = new Set<string>();
    for (const a of data?.alertes ?? []) {
      const regle = REGLES_DATES.find((r) => a.code === `DATES_${r.avant}_${r.apres}`);
      if (regle) {
        set.add(regle.avant);
        set.add(regle.apres);
      }
    }
    return set;
  }, [data?.alertes]);

  if (erreur && !data) {
    return (
      <div className={cn(carteClass, "flex items-center gap-3")} role="alert">
        <AlertTriangle className="h-4 w-4 text-amber-500" aria-hidden="true" />
        <p className="flex-1 text-[13px] text-tk-text-secondary">Le cockpit n&apos;a pas pu se charger. {erreur}</p>
        <Button size="sm" variant="outline" onClick={() => void charger()}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Réessayer
        </Button>
      </div>
    );
  }
  if (!data) return <Squelette />;

  const { projet, finances, prochaineAction: action } = data;
  const rang = phaseIndex(projet.phase);
  const defPhase = phaseDef(projet.phase);
  const enRetard = action ? action.echeance.slice(0, 10) < aujourdhuiIso() : false;

  async function changerPhase() {
    if (!phaseCible) return;
    setChangementPhase(true);
    try {
      const res = await fetch(`/api/projets/${projetId}/phase`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phase: phaseCible, creerJalons }),
      });
      if (!res.ok) {
        toast.error(await lireErreur(res, "Changement de phase impossible"));
        return;
      }
      const { jalonsCrees } = (await res.json()) as { jalonsCrees: number };
      toast.success(
        `Phase « ${phaseDef(phaseCible).label} »${jalonsCrees > 0 ? ` · ${jalonsCrees} jalon${jalonsCrees > 1 ? "s" : ""} ajouté${jalonsCrees > 1 ? "s" : ""}` : ""}`,
      );
      setPhaseCible(null);
      await charger();
      if (jalonsCrees > 0) onJalonsChange();
    } catch {
      toast.error("Connexion impossible. Réessayez.");
    } finally {
      setChangementPhase(false);
    }
  }

  async function majJalon(id: string, body: Record<string, unknown>, succes: string) {
    setActionBusy(true);
    try {
      const res = await fetch(`/api/jalons/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        toast.error(await lireErreur(res, "Mise à jour impossible"));
        return;
      }
      toast.success(succes);
      await charger();
      onJalonsChange();
    } catch {
      toast.error("Connexion impossible. Réessayez.");
    } finally {
      setActionBusy(false);
    }
  }

  async function ajouterAction(e: React.FormEvent) {
    e.preventDefault();
    if (!nouvelleAction?.titre.trim() || !nouvelleAction.date) {
      toast.error("Indiquez l'action et sa date.");
      return;
    }
    setActionBusy(true);
    try {
      const res = await fetch(`/api/projets/${projetId}/jalons`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titre: nouvelleAction.titre, echeance: nouvelleAction.date }),
      });
      if (!res.ok) {
        toast.error(await lireErreur(res, "Ajout impossible"));
        return;
      }
      setNouvelleAction(null);
      await charger();
      onJalonsChange();
    } catch {
      toast.error("Connexion impossible. Réessayez.");
    } finally {
      setActionBusy(false);
    }
  }

  async function changerFiche(fiche: string | null) {
    const res = await fetch(`/api/projets/${projetId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ficheCee: fiche }),
    });
    if (!res.ok) {
      toast.error(await lireErreur(res, "Fiche non enregistrée"));
      return;
    }
    await charger();
  }

  function reporter(jours: number) {
    if (!action) return;
    const base = new Date(Math.max(Date.now(), new Date(action.echeance).getTime()));
    base.setDate(base.getDate() + jours);
    void majJalon(action.id, { echeance: base.toISOString() }, `Reporté au ${dateCourte(base.toISOString())}`);
  }

  return (
    <div className="space-y-4">
      {/* ─── Barre de phases ─────────────────────────── */}
      <section className={carteClass} aria-labelledby="phase-titre">
        <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id="phase-titre" className="text-[13px] font-semibold text-tk-text">
            {defPhase.label}
          </h2>
          <p className="text-[12px] text-tk-text-faint">
            depuis {projet.joursDansPhase} j · {defPhase.description}
          </p>
          {projet.statut === "EN_PAUSE" && (
            <span className="rounded-md bg-orange-500/10 px-1.5 py-0.5 text-[11px] font-medium text-orange-700 dark:text-orange-300">
              En pause
            </span>
          )}
        </div>
        <ol className="grid grid-cols-4 gap-1.5 sm:grid-cols-8" aria-label="Phases de l'affaire">
          {PHASES.map((p, i) => {
            const etat = i < rang ? "fait" : i === rang ? "courant" : "avenir";
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (p.id === projet.phase) return;
                    setCreerJalons(i > rang);
                    setPhaseCible(p.id);
                  }}
                  aria-current={etat === "courant" ? "step" : undefined}
                  title={p.id === projet.phase ? p.description : `Passer en « ${p.label} »`}
                  className="focus-ring group w-full rounded-md text-left"
                >
                  <span
                    className={cn(
                      "block h-1.5 rounded-full transition-colors",
                      etat === "fait" && "bg-emerald-500",
                      etat === "courant" && "bg-tk-primary",
                      etat === "avenir" && "bg-tk-hover group-hover:bg-tk-border-hover",
                    )}
                  />
                  <span
                    className={cn(
                      "mt-1.5 block truncate text-[11.5px]",
                      etat === "courant" ? "font-semibold text-tk-text" : "text-tk-text-faint group-hover:text-tk-text-muted",
                    )}
                  >
                    {p.court}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {data.alertes.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Points d'attention">
            {data.alertes.map((a) => {
              const { classe, Icone } = ALERTE_STYLE[a.niveau];
              return (
                <li key={a.code} className={cn("inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[12px]", classe)}>
                  <Icone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {a.message}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* ─── Prochaine action ──────────────────────── */}
          <section
            className={cn(carteClass, enRetard ? "ring-1 ring-red-500/30" : action ? "ring-1 ring-tk-primary/25" : "")}
            aria-labelledby="action-titre"
          >
            <h2 id="action-titre" className={cn(titreCarteClass, "mb-2")}>
              <Target className="h-4 w-4 text-tk-text-faint" aria-hidden="true" />
              Prochaine action
            </h2>
            {action ? (
              <>
                <p className="text-[15px] font-medium text-tk-text">{action.titre}</p>
                <p className={cn("mt-0.5 flex items-center gap-1.5 text-[12.5px]", enRetard ? "text-red-600 dark:text-red-400" : "text-tk-text-muted")}>
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  {dateCourte(action.echeance)} · {relatif(action.echeance)}
                  {enRetard && " — en retard"}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" disabled={actionBusy} onClick={() => void majJalon(action.id, { fait: true }, "Action terminée")}>
                    {actionBusy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />}
                    Marquer fait
                  </Button>
                  <Button size="sm" variant="outline" disabled={actionBusy} onClick={() => reporter(7)}>
                    Reporter d&apos;une semaine
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setNouvelleAction({ titre: "", date: aujourdhuiIso() })}>
                    <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    Autre action
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[13px] text-tk-text-muted">Rien de planifié. Fixez la prochaine étape pour garder le dossier en mouvement.</p>
                <div className="flex gap-2">
                  {defPhase.jalons.length > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setCreerJalons(true);
                        setPhaseCible(projet.phase);
                      }}
                    >
                      Jalons types de la phase
                    </Button>
                  )}
                  <Button size="sm" onClick={() => setNouvelleAction({ titre: "", date: aujourdhuiIso() })}>
                    <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    Planifier une action
                  </Button>
                </div>
              </div>
            )}
            {nouvelleAction && (
              <form onSubmit={ajouterAction} className="mt-3 flex flex-wrap items-center gap-2 border-t border-tk-border pt-3">
                <label htmlFor="nouvelle-action" className="sr-only">
                  Action
                </label>
                <input
                  id="nouvelle-action"
                  value={nouvelleAction.titre}
                  onChange={(e) => setNouvelleAction({ ...nouvelleAction, titre: e.target.value })}
                  placeholder="Relancer l'installateur pour l'attestation RGE"
                  className={cn(champClass, "min-w-[220px] flex-1")}
                  autoFocus
                />
                <label htmlFor="nouvelle-action-date" className="sr-only">
                  Échéance
                </label>
                <input
                  id="nouvelle-action-date"
                  type="date"
                  value={nouvelleAction.date}
                  onChange={(e) => setNouvelleAction({ ...nouvelleAction, date: e.target.value })}
                  className={cn(champClass, "w-40")}
                />
                <Button type="submit" size="sm" disabled={actionBusy}>
                  Ajouter
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setNouvelleAction(null)}>
                  Annuler
                </Button>
              </form>
            )}
          </section>

          <PiecesChecklist
            key={`${projet.ficheCee ?? "generique"}`}
            projetId={projetId}
            phase={projet.phase}
            ficheCee={projet.ficheCee}
            pieces={data.pieces}
            codesEnErreur={codesEnErreur}
            onSaved={() => void charger()}
            onFicheChange={changerFiche}
          />
        </div>

        <div className="space-y-4">
          {/* ─── Finances ──────────────────────────────── */}
          <section className={carteClass} aria-labelledby="finances-titre">
            <h2 id="finances-titre" className={cn(titreCarteClass, "mb-3")}>
              <Wallet className="h-4 w-4 text-tk-text-faint" aria-hidden="true" />
              Finances
            </h2>
            <dl className="grid grid-cols-2 gap-2">
              {[
                { label: "Devis signé HT", valeur: eur(finances.devisSigneHT || null) },
                { label: "Encaissé HT", valeur: eur(finances.encaisseHT || null) },
                {
                  label: "Volume CEE",
                  valeur: finances.volumeCeeMWhc > 0 ? `${nombre(finances.volumeCeeMWhc)} MWhc` : "—",
                },
                { label: "Prime estimée", valeur: eur(finances.primeEstimee || null) },
              ].map((m) => (
                <div key={m.label} className="rounded-lg bg-tk-hover/60 px-2.5 py-2">
                  <dt className="text-[11px] text-tk-text-faint">{m.label}</dt>
                  <dd className="text-[15px] font-semibold tabular-nums text-tk-text">{m.valeur}</dd>
                </div>
              ))}
            </dl>
            {finances.devisSigneHT > 0 && (
              <div className="mt-3">
                <div className="flex justify-between text-[11px] text-tk-text-faint">
                  <span>Facturé {eur(finances.factureHT)}</span>
                  <span>{Math.round((finances.factureHT / finances.devisSigneHT) * 100)} % du signé</span>
                </div>
                <div
                  className="mt-1 h-1.5 overflow-hidden rounded-full bg-tk-hover"
                  role="progressbar"
                  aria-label="Part facturée du devis signé"
                  aria-valuenow={Math.round((finances.factureHT / finances.devisSigneHT) * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-tk-primary"
                    style={{ width: `${Math.min(100, (finances.factureHT / finances.devisSigneHT) * 100)}%` }}
                  />
                </div>
              </div>
            )}
            {finances.primeVersee > 0 && (
              <p className="mt-2 text-[11.5px] text-emerald-600 dark:text-emerald-400">Prime versée : {eur(finances.primeVersee)}</p>
            )}
            {finances.devisSigneHT === 0 && finances.primeEstimee === 0 && (
              <p className="mt-2 text-[11.5px] text-tk-text-faint">
                Les montants apparaissent dès qu&apos;un devis est accepté ou qu&apos;une aide CEE est chiffrée.
              </p>
            )}
          </section>

          <IntervenantsCard
            projetId={projetId}
            clientId={data.client.id}
            intervenants={data.intervenants}
            interlocuteurs={data.client.interlocuteurs}
            onChange={() => void charger()}
          />

          <JournalActivite
            activites={data.activites}
            onChange={(activites: ActiviteDTO[]) => setData({ ...data, activites })}
            cible={{ projetId }}
            interlocuteurs={data.client.interlocuteurs}
          />
        </div>
      </div>

      {/* ─── Confirmation de changement de phase ─────── */}
      <Dialog open={phaseCible !== null} onOpenChange={(o) => !o && setPhaseCible(null)}>
        <DialogContent className="max-w-md">
          {phaseCible && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {phaseCible === projet.phase ? "Jalons types de la phase" : `Passer en « ${phaseDef(phaseCible).label} »`}
                </DialogTitle>
                <DialogDescription>
                  {phaseCible === projet.phase
                    ? "Ajoute les étapes habituelles de cette phase comme jalons."
                    : phaseIndex(phaseCible) < rang
                      ? "Retour à une phase précédente. Le changement est tracé dans le journal."
                      : phaseDef(phaseCible).description}
                </DialogDescription>
              </DialogHeader>
              {phaseDef(phaseCible).jalons.length > 0 && (
                <label className="flex items-start gap-2.5 rounded-lg border border-tk-border p-3 text-[13px]">
                  <input
                    type="checkbox"
                    checked={creerJalons}
                    onChange={(e) => setCreerJalons(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="font-medium text-tk-text">Ajouter les jalons types</span>
                    <span className="mt-1 block space-y-0.5 text-[12px] text-tk-text-muted">
                      {phaseDef(phaseCible).jalons.map((j) => (
                        <span key={j.titre} className="block">
                          {j.titre} · J+{j.delaiJours}
                        </span>
                      ))}
                    </span>
                  </span>
                </label>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setPhaseCible(null)}>
                  Annuler
                </Button>
                <Button onClick={() => void changerPhase()} disabled={changementPhase || (phaseCible === projet.phase && !creerJalons)}>
                  {changementPhase && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  {phaseCible === projet.phase ? "Ajouter les jalons" : "Changer de phase"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
