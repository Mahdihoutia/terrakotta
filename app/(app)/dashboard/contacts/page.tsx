"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import StatusBadge from "@/components/dashboard/StatusBadge";
import {
  Plus,
  Search,
  Filter,
  Mail,
  Phone,
  X,
  Loader2,
  Trash2,
  Download,
  FileSpreadsheet,
  FileText,
  Upload,
} from "lucide-react";
import { ImportDialog } from "@/components/dashboard/imports";
import { cn } from "@/lib/utils";
import { useContacts } from "@/lib/hooks/use-contacts";
import { useLocalStorage } from "@/lib/hooks/useLocalStorage";
import { exportToExcel, exportToPdf } from "@/lib/export-leads";
import type { ClientType, LeadStatus, LeadSource, Lead } from "@/types";
import { motion, AnimatePresence } from "framer-motion";
import { aRelancer, JOURS_RELANCE } from "@/lib/affaires/synthese";
import type { Contact } from "@/lib/hooks/use-contacts";

type VueId = "TOUS" | "A_RELANCER" | "AFFAIRE_EN_COURS" | "SANS_ACTION";

interface VueEnregistree {
  id: string;
  nom: string;
  vue: VueId;
  type: string;
  statut: string;
  search: string;
}

const VUES: { id: VueId; label: string; aide: string }[] = [
  { id: "TOUS", label: "Tous les comptes", aide: "" },
  { id: "A_RELANCER", label: "À relancer", aide: `Aucun échange depuis ${JOURS_RELANCE} jours` },
  { id: "AFFAIRE_EN_COURS", label: "Affaire en cours", aide: "Au moins une affaire active" },
  { id: "SANS_ACTION", label: "Sans prochaine action", aide: "Affaire active sans jalon planifié" },
];

function dansVue(c: Contact, vue: VueId): boolean {
  const s = c.synthese;
  if (vue === "TOUS" || !s) return vue === "TOUS";
  if (vue === "A_RELANCER") return aRelancer(s, c.statut);
  if (vue === "AFFAIRE_EN_COURS") return s.affairesActives > 0;
  return s.affairesActives > 0 && !s.prochaineAction;
}

const JOUR = 86_400_000;
function ilYa(iso: string | null): { texte: string; ancien: boolean } {
  if (!iso) return { texte: "Jamais", ancien: true };
  const j = Math.floor((Date.now() - new Date(iso).getTime()) / JOUR);
  return {
    texte: j <= 0 ? "Aujourd'hui" : j === 1 ? "Hier" : `Il y a ${j} j`,
    ancien: j > JOURS_RELANCE,
  };
}

function echeanceTexte(iso: string): { texte: string; retard: boolean } {
  const jour = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const ecart = Math.round((jour(new Date(iso)) - jour(new Date())) / JOUR);
  if (ecart < 0) return { texte: `En retard de ${-ecart} j`, retard: true };
  if (ecart === 0) return { texte: "Aujourd'hui", retard: false };
  if (ecart === 1) return { texte: "Demain", retard: false };
  return {
    texte: new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short" }).format(new Date(iso)),
    retard: false,
  };
}

const TYPE_STYLES: Record<string, string> = {
  PARTICULIER: "bg-blue-400/10 text-blue-400",
  PROFESSIONNEL: "bg-emerald-400/10 text-emerald-400",
  COLLECTIVITE: "bg-violet-400/10 text-violet-400",
};

const TYPE_LABELS: Record<string, string> = {
  PARTICULIER: "Particulier (hérité)",
  PROFESSIONNEL: "Professionnel",
  COLLECTIVITE: "Collectivité",
};

function formatCurrency(amount?: number | null): string {
  if (amount === undefined || amount === null) return "\u2014";
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(amount);
}

const EMPTY_FORM = {
  nom: "",
  prenom: "",
  email: "",
  telephone: "",
  adresse: "",
  ville: "",
  codePostal: "",
  departement: "",
  raisonSociale: "",
  siret: "",
  fonction: "",
  type: "PROFESSIONNEL" as ClientType,
  source: "SITE_WEB" as LeadSource,
  statut: "NOUVEAU" as LeadStatus,
  budgetEstime: "",
  notes: "",
};

export default function ContactsPage() {
  const { contacts, loading, error, addContact, deleteContact, refresh } = useContacts();
  const [showImport, setShowImport] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [filterType, setFilterType] = useLocalStorage<string>(
    "kilowater:contacts:filterType",
    "TOUS"
  );
  const [search, setSearch] = useLocalStorage<string>(
    "kilowater:contacts:search",
    ""
  );
  const [showForm, setShowForm] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const [filterStatut, setFilterStatut] = useLocalStorage<string>(
    "kilowater:contacts:filterStatut",
    "TOUS"
  );

  const [vue, setVue] = useLocalStorage<VueId>("kilowater:contacts:vue", "TOUS");
  const [vuesEnregistrees, setVuesEnregistrees] = useLocalStorage<VueEnregistree[]>(
    "kilowater:contacts:vues",
    [],
  );
  const [nomVue, setNomVue] = useState<string | null>(null);

  function appliquerVue(v: VueEnregistree) {
    setVue(v.vue);
    setFilterType(v.type);
    setFilterStatut(v.statut);
    setSearch(v.search);
  }

  function enregistrerVue(e: React.FormEvent) {
    e.preventDefault();
    const nom = nomVue?.trim();
    if (!nom) return;
    setVuesEnregistrees([
      ...vuesEnregistrees.filter((v) => v.nom !== nom),
      { id: `${Date.now()}`, nom, vue, type: filterType, statut: filterStatut, search },
    ]);
    setNomVue(null);
  }

  const filtered = contacts.filter((c) => {
    if (!dansVue(c, vue)) return false;
    const matchType = filterType === "TOUS" || c.type === filterType;
    const matchStatut = filterStatut === "TOUS" || c.statut === filterStatut;
    const q = search.toLowerCase();
    const matchSearch =
      !search ||
      c.nom.toLowerCase().includes(q) ||
      c.prenom?.toLowerCase().includes(q) ||
      c.email?.toLowerCase().includes(q) ||
      c.telephone?.toLowerCase().includes(q) ||
      c.raisonSociale?.toLowerCase().includes(q) ||
      c.adresse?.toLowerCase().includes(q) ||
      c.ville?.toLowerCase().includes(q) ||
      c.fonction?.toLowerCase().includes(q) ||
      c.synthese?.interlocuteurPrincipal?.toLowerCase().includes(q);
    return matchType && matchStatut && matchSearch;
  });

  async function handleCreate() {
    setFormError(null);
    if (!form.nom.trim()) {
      setFormError("Le nom est requis.");
      return;
    }
    const budget = form.budgetEstime.trim()
      ? Number(form.budgetEstime)
      : null;
    if (budget !== null && Number.isNaN(budget)) {
      setFormError("Budget estimé : valeur numérique invalide.");
      return;
    }
    setSubmitting(true);
    const created = await addContact({
      nom: form.nom.trim(),
      prenom: form.prenom.trim() || null,
      email: form.email.trim() || null,
      telephone: form.telephone.trim() || null,
      adresse: form.adresse.trim() || null,
      ville: form.ville.trim() || null,
      codePostal: form.codePostal.trim() || null,
      departement: form.departement.trim() || null,
      raisonSociale: form.raisonSociale.trim() || null,
      siret: form.siret.trim() || null,
      fonction: form.fonction.trim() || null,
      type: form.type,
      source: form.source,
      statut: form.statut,
      budgetEstime: budget,
      notes: form.notes.trim() || null,
    });
    setSubmitting(false);
    if (!created) {
      // error déjà posé par le hook — on garde le formulaire ouvert
      return;
    }
    setForm(EMPTY_FORM);
    setShowForm(false);
  }

  async function handleDelete(id: string, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    await deleteContact(id);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-tk-text-faint" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <p className="text-red-400 text-sm">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-tk-text">Contacts</h1>
          <p className="text-tk-text-faint">
            Clients et contacts professionnels — {contacts.length} au total
          </p>
        </div>
        <div className="flex gap-2">
          {/* Export dropdown */}
          <div className="relative">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowExport(!showExport)}
              className="border-tk-border bg-tk-surface text-tk-text-secondary hover:bg-tk-hover"
            >
              <Download className="mr-2 h-4 w-4" />
              Exporter
            </Button>
            <AnimatePresence>
              {showExport && (
                <motion.div
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  className="absolute right-0 top-full z-50 mt-1 w-48 rounded-xl glass p-1"
                >
                  <button
                    onClick={() => { exportToExcel(filtered as unknown as Lead[], "contacts-kilowater"); setShowExport(false); }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-tk-text-secondary hover:bg-tk-hover"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-green-400" />
                    Export Excel (.xlsx)
                  </button>
                  <button
                    onClick={() => { exportToPdf(filtered as unknown as Lead[], "contacts-kilowater"); setShowExport(false); }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-tk-text-secondary hover:bg-tk-hover"
                  >
                    <FileText className="h-4 w-4 text-red-400" />
                    Export PDF
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowImport(true)}
            className="border-tk-border bg-tk-surface text-tk-text-secondary hover:bg-tk-hover"
          >
            <Upload className="mr-2 h-4 w-4" />
            Importer
          </Button>
          <Button size="sm" onClick={() => setShowForm(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Nouveau contact
          </Button>
        </div>
      </div>

      <ImportDialog
        entity="contact"
        open={showImport}
        onOpenChange={setShowImport}
        onDone={() => void refresh()}
      />

      {/* Formulaire nouveau contact */}
      <AnimatePresence>
        {showForm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
          >
            <div className="glass rounded-2xl p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-tk-text">Nouveau contact</h3>
                <button onClick={() => setShowForm(false)} className="text-tk-text-faint hover:text-tk-text-secondary">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-tk-text-muted">Nom *</label>
                  <input type="text" value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })}
                    placeholder="Nom de famille" className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-tk-text-muted">Prénom</label>
                  <input type="text" value={form.prenom} onChange={(e) => setForm({ ...form, prenom: e.target.value })}
                    placeholder="Prénom" className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-tk-text-muted">Email</label>
                  <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="email@exemple.fr" className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-tk-text-muted">Téléphone</label>
                  <input type="tel" value={form.telephone} onChange={(e) => setForm({ ...form, telephone: e.target.value })}
                    placeholder="06 XX XX XX XX" className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-tk-text-muted">Entreprise</label>
                  <input type="text" value={form.raisonSociale} onChange={(e) => setForm({ ...form, raisonSociale: e.target.value })}
                    placeholder="Raison sociale" className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-tk-text-muted">N° SIRET</label>
                  <input type="text" value={form.siret} onChange={(e) => setForm({ ...form, siret: e.target.value })}
                    placeholder="123 456 789 00012" className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-tk-text-muted">Fonction</label>
                  <input type="text" value={form.fonction} onChange={(e) => setForm({ ...form, fonction: e.target.value })}
                    placeholder="Ex: Directeur technique" className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-tk-text-muted">Type</label>
                  <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ClientType })}
                    className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text">
                    <option value="PROFESSIONNEL">Professionnel</option>
                    <option value="COLLECTIVITE">Collectivité</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-tk-text-muted">Source</label>
                  <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value as LeadSource })}
                    className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text">
                    <option value="SITE_WEB">Site web</option>
                    <option value="RECOMMANDATION">Recommandation</option>
                    <option value="RESEAU">Réseau</option>
                    <option value="DEMARCHAGE">Démarchage</option>
                    <option value="AUTRE">Autre</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-tk-text-muted">Statut</label>
                  <select value={form.statut} onChange={(e) => setForm({ ...form, statut: e.target.value as LeadStatus })}
                    className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text">
                    <option value="NOUVEAU">Nouveau</option>
                    <option value="CONTACTE">Contacté</option>
                    <option value="QUALIFIE">Qualifié</option>
                    <option value="PROPOSITION">Proposition</option>
                    <option value="GAGNE">Gagné</option>
                    <option value="PERDU">Perdu</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-tk-text-muted">Budget estimé (€)</label>
                  <input type="number" value={form.budgetEstime} onChange={(e) => setForm({ ...form, budgetEstime: e.target.value })}
                    placeholder="Ex: 25000" className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text" />
                </div>
                <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                  <label className="text-xs font-medium text-tk-text-muted">Adresse</label>
                  <input type="text" value={form.adresse} onChange={(e) => setForm({ ...form, adresse: e.target.value })}
                    placeholder="123 rue de la Paix" className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-tk-text-muted">Ville</label>
                  <input type="text" value={form.ville} onChange={(e) => setForm({ ...form, ville: e.target.value })}
                    placeholder="Paris" className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-tk-text-muted">Code postal</label>
                  <input type="text" value={form.codePostal} onChange={(e) => setForm({ ...form, codePostal: e.target.value })}
                    placeholder="75001" className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-tk-text-muted">Département</label>
                  <input type="text" value={form.departement} onChange={(e) => setForm({ ...form, departement: e.target.value })}
                    placeholder="75" className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text" />
                </div>
                <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                  <label className="text-xs font-medium text-tk-text-muted">Notes</label>
                  <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    rows={2} placeholder="Informations complémentaires..."
                    className="w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text resize-none" />
                </div>
              </div>
              {(formError || error) && (
                <div
                  role="alert"
                  className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400"
                >
                  {formError ?? error}
                </div>
              )}
              <div className="mt-4 flex gap-2">
                <Button size="sm" onClick={handleCreate} disabled={submitting}>
                  {submitting ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-2 h-3.5 w-3.5" />}
                  Créer le contact
                </Button>
                <Button variant="outline" size="sm" onClick={() => setShowForm(false)}
                  className="border-tk-border bg-tk-surface text-tk-text-secondary hover:bg-tk-hover">
                  Annuler
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Indicateurs */}
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { label: "Comptes", valeur: String(contacts.length), vueCible: "TOUS" as VueId },
          {
            label: "À relancer",
            valeur: String(contacts.filter((c) => dansVue(c, "A_RELANCER")).length),
            vueCible: "A_RELANCER" as VueId,
          },
          {
            label: "Avec affaire en cours",
            valeur: String(contacts.filter((c) => dansVue(c, "AFFAIRE_EN_COURS")).length),
            vueCible: "AFFAIRE_EN_COURS" as VueId,
          },
          {
            label: "CA signé cumulé (HT)",
            valeur: formatCurrency(contacts.reduce((t, c) => t + (c.synthese?.caSigneHT ?? 0), 0)),
            vueCible: null,
          },
        ].map((k) => {
          const contenu = (
            <>
              <p className="text-xs text-tk-text-faint">{k.label}</p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums text-tk-text">{k.valeur}</p>
            </>
          );
          return k.vueCible ? (
            <button
              key={k.label}
              type="button"
              onClick={() => setVue(k.vueCible)}
              aria-pressed={vue === k.vueCible}
              className={cn(
                "focus-ring glass rounded-2xl px-4 py-3 text-left transition-colors hover:bg-tk-hover",
                vue === k.vueCible && "ring-1 ring-tk-primary/40",
              )}
            >
              {contenu}
            </button>
          ) : (
            <div key={k.label} className="glass rounded-2xl px-4 py-3">
              {contenu}
            </div>
          );
        })}
      </div>

      {/* Vues */}
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Vues des comptes">
        {VUES.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={vue === v.id}
            title={v.aide || undefined}
            onClick={() => setVue(v.id)}
            className={cn(
              "focus-ring h-8 rounded-lg px-3 text-[13px] transition-colors",
              vue === v.id ? "bg-tk-text text-tk-bg font-medium" : "text-tk-text-muted hover:bg-tk-hover",
            )}
          >
            {v.label}
          </button>
        ))}
        {vuesEnregistrees.length > 0 && <span className="mx-1 h-5 w-px bg-tk-border" aria-hidden="true" />}
        {vuesEnregistrees.map((v) => (
          <span key={v.id} className="group inline-flex items-center rounded-lg border border-tk-border">
            <button
              type="button"
              onClick={() => appliquerVue(v)}
              className="focus-ring h-7 rounded-l-lg pl-2.5 pr-1.5 text-[12.5px] text-tk-text-secondary hover:bg-tk-hover"
            >
              {v.nom}
            </button>
            <button
              type="button"
              aria-label={`Supprimer la vue ${v.nom}`}
              onClick={() => setVuesEnregistrees(vuesEnregistrees.filter((x) => x.id !== v.id))}
              className="focus-ring h-7 rounded-r-lg px-1.5 text-tk-text-faint hover:bg-tk-hover hover:text-red-500"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {nomVue === null ? (
          <button
            type="button"
            onClick={() => setNomVue("")}
            className="focus-ring ml-auto inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12.5px] text-tk-primary hover:bg-tk-primary/10"
          >
            <Plus className="h-3.5 w-3.5" />
            Enregistrer la vue
          </button>
        ) : (
          <form onSubmit={enregistrerVue} className="ml-auto flex items-center gap-1.5">
            <label htmlFor="nom-vue" className="sr-only">Nom de la vue</label>
            <input
              id="nom-vue"
              autoFocus
              value={nomVue}
              onChange={(e) => setNomVue(e.target.value)}
              placeholder="Copros Lyon à relancer"
              className="h-8 w-48 rounded-lg border border-tk-border bg-tk-surface px-2.5 text-[12.5px] text-tk-text outline-none focus-visible:ring-2 focus-visible:ring-tk-primary/40"
            />
            <Button type="submit" size="sm">Enregistrer</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setNomVue(null)}>Annuler</Button>
          </form>
        )}
      </div>

      {/* Filtres */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex h-9 flex-1 items-center gap-2 rounded-lg border border-tk-border bg-tk-surface px-3 sm:max-w-sm">
          <Search className="h-4 w-4 text-tk-text-faint" />
          <input type="text" aria-label="Rechercher un compte" placeholder="Compte, interlocuteur, ville, téléphone…" value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-full w-full bg-transparent text-sm text-tk-text outline-none placeholder:text-tk-text-faint" />
          {search && (
            <button aria-label="Effacer la recherche" onClick={() => setSearch("")} className="text-tk-text-faint hover:text-tk-text-secondary">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Filter className="mr-1 h-4 w-4 text-tk-text-faint" />
          {["TOUS", "PROFESSIONNEL", "COLLECTIVITE"].map((t) => (
            <Button key={t} variant={filterType === t ? "default" : "outline"} size="sm"
              onClick={() => setFilterType(t)}
              className={cn("text-xs", filterType !== t && "border-tk-border bg-tk-surface text-tk-text-muted hover:bg-tk-hover hover:text-tk-text-secondary")}>
              {t === "TOUS" ? "Tous types" : TYPE_LABELS[t]}
            </Button>
          ))}
        </div>
        <select
          value={filterStatut}
          aria-label="Statut commercial"
          onChange={(e) => setFilterStatut(e.target.value)}
          className="rounded-lg border border-tk-border bg-tk-surface px-2 py-1.5 text-xs text-tk-text-muted focus:outline-none"
        >
          <option value="TOUS">Tous les statuts</option>
          <option value="NOUVEAU">Nouveau</option>
          <option value="CONTACTE">Contacté</option>
          <option value="QUALIFIE">Qualifié</option>
          <option value="PROPOSITION">Proposition</option>
          <option value="GAGNE">Gagné</option>
          <option value="PERDU">Perdu</option>
        </select>
        <p className="text-xs text-tk-text-faint sm:ml-auto">{filtered.length} compte{filtered.length > 1 ? "s" : ""}</p>
      </div>

      {/* Tableau */}
      <div className="glass rounded-2xl overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="border-white/[0.06] hover:bg-transparent">
              <TableHead>Compte</TableHead>
              <TableHead>Type</TableHead>
              <TableHead className="text-right">Affaires</TableHead>
              <TableHead className="text-right">CA signé HT</TableHead>
              <TableHead>Dernier échange</TableHead>
              <TableHead>Prochaine action</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead className="w-[112px]"><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((contact) => {
              const s = contact.synthese;
              const personne = contact.prenom ? `${contact.prenom} ${contact.nom}` : contact.nom;
              const titre = contact.raisonSociale ?? personne;
              const sousTitre = [
                contact.raisonSociale ? (s?.interlocuteurPrincipal ?? personne) : null,
                contact.ville,
              ].filter(Boolean).join(" · ");
              const echange = ilYa(s?.dernierEchange ?? null);
              const action = s?.prochaineAction ? echeanceTexte(s.prochaineAction.echeance) : null;
              return (
                <TableRow key={contact.id} className="group border-white/[0.04] hover:bg-tk-surface">
                  <TableCell className="max-w-[260px]">
                    <Link href={`/dashboard/contacts/${contact.id}`} className="block focus-ring rounded">
                      <p className="truncate font-medium text-tk-text">{titre}</p>
                      {sousTitre && <p className="truncate text-[11.5px] text-tk-text-faint">{sousTitre}</p>}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge className={cn("text-xs", TYPE_STYLES[contact.type])}>
                      {TYPE_LABELS[contact.type]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right text-sm tabular-nums text-tk-text-secondary">
                    {s && s.affairesTotal > 0 ? (
                      <><span className="font-medium text-tk-text">{s.affairesActives}</span><span className="text-tk-text-faint"> / {s.affairesTotal}</span></>
                    ) : (
                      <span className="text-tk-text-faint">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right text-sm tabular-nums font-medium text-tk-text-secondary">
                    {s && s.caSigneHT > 0 ? formatCurrency(s.caSigneHT) : <span className="font-normal text-tk-text-faint">—</span>}
                  </TableCell>
                  <TableCell>
                    <span className={cn("text-[12.5px]", echange.ancien && contact.statut !== "PERDU" ? "font-medium text-amber-600 dark:text-amber-400" : "text-tk-text-muted")}>
                      {echange.texte}
                    </span>
                  </TableCell>
                  <TableCell className="max-w-[240px]">
                    {s?.prochaineAction && action ? (
                      <Link href={`/dashboard/projets/${s.prochaineAction.projetId}`} className="block focus-ring rounded">
                        <p className="truncate text-[12.5px] text-tk-text-secondary">{s.prochaineAction.titre}</p>
                        <p className={cn("text-[11.5px]", action.retard ? "font-medium text-red-600 dark:text-red-400" : "text-tk-text-faint")}>{action.texte}</p>
                      </Link>
                    ) : s && s.affairesActives > 0 ? (
                      <span className="text-[12.5px] text-amber-600 dark:text-amber-400">À planifier</span>
                    ) : (
                      <span className="text-[12.5px] text-tk-text-faint">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <StatusBadge statut={contact.statut} />
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      {contact.telephone && (
                        <a href={`tel:${contact.telephone}`} aria-label={`Appeler ${titre}`} title={contact.telephone}
                          className="focus-ring inline-flex h-7 w-7 items-center justify-center rounded-md text-tk-text-muted hover:bg-tk-hover hover:text-tk-text">
                          <Phone className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {contact.email && (
                        <a href={`mailto:${contact.email}`} aria-label={`Écrire à ${titre}`} title={contact.email}
                          className="focus-ring inline-flex h-7 w-7 items-center justify-center rounded-md text-tk-text-muted hover:bg-tk-hover hover:text-tk-text">
                          <Mail className="h-3.5 w-3.5" />
                        </a>
                      )}
                      <Button variant="ghost" size="icon" aria-label={`Supprimer ${titre}`} className="h-7 w-7 text-tk-text-muted hover:text-red-400"
                        onClick={(e) => handleDelete(contact.id, e)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="py-12 text-center text-sm text-tk-text-faint">
                  {vue === "A_RELANCER"
                    ? "Aucun compte à relancer : tous ont eu un échange récent."
                    : vue === "SANS_ACTION"
                      ? "Toutes les affaires actives ont une prochaine action planifiée."
                      : "Aucun compte ne correspond à ces filtres."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
