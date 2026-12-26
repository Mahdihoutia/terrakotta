"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  Save,
  Trash2,
  Loader2,
  Pencil,
  X,
  FolderKanban,
  User,
  Calendar,
  Euro,
  MapPin,
  CheckCircle2,
  Circle,
  FileText,
  Briefcase,
  BadgeEuro,
  Plus,
  AlertTriangle,
  Paperclip,
  ExternalLink,
  Link2Off,
  ClipboardCheck,
  Calculator,
  Ruler,
  Zap,
  Leaf,
  Activity,
  ArrowUpRight,
  Gauge,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { showApiError, showNetworkError } from "@/lib/api-errors";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import SitePicker from "@/components/dashboard/affaire/SitePicker";
import AffaireCockpit from "@/components/dashboard/affaire/AffaireCockpit";

/* ─── Types ────────────────────────────────────────────── */

type ProjetStatut = "EN_ATTENTE" | "EN_COURS" | "EN_PAUSE" | "TERMINE" | "ANNULE";
type ClientType = "PARTICULIER" | "PROFESSIONNEL" | "COLLECTIVITE";
type CategorieCible =
  | "PARTICULIER"
  | "RESIDENTIEL_COLLECTIF"
  | "TERTIAIRE"
  | "INDUSTRIE"
  | "AGRICULTURE";
const CATEGORIE_CIBLE_LABELS: Record<CategorieCible, string> = {
  PARTICULIER: "Particulier (hérité)",
  RESIDENTIEL_COLLECTIF: "Résidentiel collectif",
  TERTIAIRE: "Tertiaire",
  INDUSTRIE: "Industrie",
  AGRICULTURE: "Agriculture",
};

/** Catégories proposées à la saisie : Kilowater est exclusivement B2B.
 *  PARTICULIER reste dans l'enum pour afficher proprement les données héritées. */
const CATEGORIES_CIBLE_B2B = (Object.keys(CATEGORIE_CIBLE_LABELS) as CategorieCible[]).filter(
  (c) => c !== "PARTICULIER",
);
type DevisStatut = "BROUILLON" | "ENVOYE" | "ACCEPTE" | "REFUSE";
type AideStatut = string;

interface Jalon {
  id: string;
  titre: string;
  echeance: string;
  fait: boolean;
}

interface DevisLigne {
  id: string;
  designation: string;
  unite: string;
  quantite: number;
  prixUnitHT: number;
  tauxTVA: number;
  ordre: number;
}

interface Devis {
  id: string;
  numero: string;
  objet: string | null;
  statut: DevisStatut;
  montantHT: number;
  tauxTVA: number;
  dateEmis: string;
  dateValide: string | null;
  lignes: DevisLigne[];
}

interface Aide {
  id: string;
  type: string;
  nom: string;
  montant: number | null;
  numeroDossier: string | null;
  statut: AideStatut;
  dateDepot: string | null;
  dateAccord: string | null;
  notes: string | null;
}

type DocumentType = "RAPPORT_VISITE" | "NOTE_DIMENSIONNEMENT" | "DEVIS" | "AUDIT";
type DocumentStatut = "BROUILLON" | "EN_COURS" | "TERMINE" | "ENVOYE";

interface ProjetDocument {
  id: string;
  titre: string;
  reference: string;
  type: DocumentType;
  statut: DocumentStatut;
  clientNom: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ProjetDetail {
  id: string;
  titre: string;
  description: string | null;
  statut: ProjetStatut;
  typeClient: ClientType;
  categorieCible: CategorieCible;
  typeTravaux: string | null;
  adresseChantier: string | null;
  siteId: string | null;
  siteNom: string | null;
  budgetPrevu: number | null;
  budgetDepense: number | null;
  dateDebut: string | null;
  dateFin: string | null;
  clientId: string;
  client: {
    id: string;
    nom: string;
    prenom: string | null;
    email: string | null;
    telephone: string | null;
    type: string;
  };
  jalons: Jalon[];
  devis: Devis[];
  aides: Aide[];
  documents: ProjetDocument[];
  indicateursEnergetiques: IndicateursEnergetiques | null;
  createdAt: string;
  updatedAt: string;
}

type ClasseDpe = "A" | "B" | "C" | "D" | "E" | "F" | "G";

interface IndicateursEnergetiques {
  cepKwhM2: number | null;
  gesKgM2: number | null;
  classeDpe: ClasseDpe | null;
  classeGes: ClasseDpe | null;
  classeFinale: ClasseDpe | null;
  hTotalWK: number | null;
  pertesTBaseW: number | null;
  calculeLe: string | null;
  moteurVersion: string | null;
}

/** Couleurs officielles DPE (étiquette énergie). */
const DPE_COLORS: Record<ClasseDpe, string> = {
  A: "bg-emerald-500 text-white",
  B: "bg-lime-500 text-white",
  C: "bg-yellow-400 text-slate-900",
  D: "bg-amber-400 text-slate-900",
  E: "bg-orange-500 text-white",
  F: "bg-red-500 text-white",
  G: "bg-red-700 text-white",
};

const GES_COLORS: Record<ClasseDpe, string> = {
  A: "bg-violet-200 text-violet-900",
  B: "bg-violet-300 text-violet-900",
  C: "bg-violet-400 text-white",
  D: "bg-violet-500 text-white",
  E: "bg-violet-600 text-white",
  F: "bg-violet-700 text-white",
  G: "bg-violet-900 text-white",
};

interface AvailableDocument {
  id: string;
  titre: string;
  reference: string;
  type: DocumentType;
  statut: DocumentStatut;
  projetId: string | null;
}

const DOC_TYPE_LABEL: Record<DocumentType, string> = {
  RAPPORT_VISITE: "Rapport de visite",
  NOTE_DIMENSIONNEMENT: "Note de dimensionnement",
  DEVIS: "Devis",
  AUDIT: "Audit énergétique",
};

const DOC_TYPE_ICON: Record<DocumentType, React.ComponentType<{ className?: string }>> = {
  RAPPORT_VISITE: ClipboardCheck,
  NOTE_DIMENSIONNEMENT: Ruler,
  DEVIS: Calculator,
  AUDIT: FileText,
};

const DOC_STATUT_COLORS: Record<DocumentStatut, string> = {
  BROUILLON: "bg-slate-500/15 text-slate-400 border-slate-500/20",
  EN_COURS: "bg-blue-500/15 text-blue-400 border-blue-500/20",
  TERMINE: "bg-emerald-500/15 text-emerald-400 border-emerald-500/20",
  ENVOYE: "bg-violet-500/15 text-violet-400 border-violet-500/20",
};

const DOC_STATUT_LABEL: Record<DocumentStatut, string> = {
  BROUILLON: "Brouillon",
  EN_COURS: "En cours",
  TERMINE: "Terminé",
  ENVOYE: "Envoyé",
};

interface ClientOption {
  id: string;
  nom: string;
  prenom: string | null;
  type: string;
}

/* ─── Constants ────────────────────────────────────────── */

const STATUT_COLORS: Record<ProjetStatut, string> = {
  EN_ATTENTE: "bg-amber-500/15 text-amber-400 border-amber-500/20",
  EN_COURS: "bg-blue-500/15 text-blue-400 border-blue-500/20",
  EN_PAUSE: "bg-orange-500/15 text-orange-400 border-orange-500/20",
  TERMINE: "bg-emerald-500/15 text-emerald-400 border-emerald-500/20",
  ANNULE: "bg-red-500/15 text-red-400 border-red-500/20",
};

const STATUT_LABELS: Record<ProjetStatut, string> = {
  EN_ATTENTE: "En attente",
  EN_COURS: "En cours",
  EN_PAUSE: "En pause",
  TERMINE: "Terminé",
  ANNULE: "Annulé",
};

const DEVIS_STATUT_COLORS: Record<DevisStatut, string> = {
  BROUILLON: "bg-slate-500/15 text-slate-400 border-slate-500/20",
  ENVOYE: "bg-blue-500/15 text-blue-400 border-blue-500/20",
  ACCEPTE: "bg-emerald-500/15 text-emerald-400 border-emerald-500/20",
  REFUSE: "bg-red-500/15 text-red-400 border-red-500/20",
};

const DEVIS_STATUT_LABELS: Record<DevisStatut, string> = {
  BROUILLON: "Brouillon",
  ENVOYE: "Envoyé",
  ACCEPTE: "Accepté",
  REFUSE: "Refusé",
};

const TYPE_LABELS: Record<ClientType, string> = {
  PARTICULIER: "Particulier (hérité)",
  PROFESSIONNEL: "Professionnel",
  COLLECTIVITE: "Collectivité",
};

/** Aides B2B. Une valeur d'enum héritée (aide particulier) s'affiche « Autre (hérité) ». */
const AIDE_TYPE_LABELS: Record<string, string> = {
  CEE: "CEE",
  ECO_PTZ: "Éco-PTZ",
  AIDE_LOCALE: "Aide locale",
  COUP_DE_POUCE: "Coup de pouce",
  AUTRE: "Autre",
};

const AIDE_TYPE_COLORS: Record<string, string> = {
  CEE: "bg-sky-500/15 text-sky-400 border-sky-500/20",
  ECO_PTZ: "bg-teal-500/15 text-teal-400 border-teal-500/20",
  AUTRE: "bg-slate-500/15 text-slate-400 border-slate-500/20",
};

const TYPES_TRAVAUX = [
  "PAC air/eau",
  "PAC air/air",
  "Isolation murs",
  "Isolation combles",
  "Isolation plancher",
  "VMC",
  "Chaudière",
  "Audit énergétique",
  "Rénovation globale",
  "Autre",
];

/* ─── Helpers ──────────────────────────────────────────── */

function formatCurrency(amount?: number | null): string {
  if (amount === undefined || amount === null) return "\u2014";
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(iso?: string | null): string {
  if (!iso) return "\u2014";
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function budgetProgress(prevu: number | null, depense: number | null): number {
  if (!prevu || prevu === 0) return 0;
  return Math.min(100, Math.round(((depense ?? 0) / prevu) * 100));
}

/* ─── Component ────────────────────────────────────────── */

interface Props {
  params: Promise<{ id: string }>;
}

export default function ProjetDetailPage({ params }: Props) {
  const { id } = use(params);
  const router = useRouter();

  const [projet, setProjet] = useState<ProjetDetail | null>(null);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Jalons UI state
  const [newJalonTitre, setNewJalonTitre] = useState("");
  const [newJalonDate, setNewJalonDate] = useState("");
  const [jalonCreating, setJalonCreating] = useState(false);
  const [jalonError, setJalonError] = useState<string | null>(null);
  const [jalonBusyId, setJalonBusyId] = useState<string | null>(null);

  // Documents UI state
  const [availableDocs, setAvailableDocs] = useState<AvailableDocument[]>([]);
  const [docsAvailableLoading, setDocsAvailableLoading] = useState(false);
  const [selectedDocToAttach, setSelectedDocToAttach] = useState("");
  const [docBusyId, setDocBusyId] = useState<string | null>(null);
  const [docAttaching, setDocAttaching] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);

  const [form, setForm] = useState({
    titre: "",
    description: "",
    statut: "EN_ATTENTE" as ProjetStatut,
    typeClient: "PROFESSIONNEL" as ClientType,
    categorieCible: "TERTIAIRE" as CategorieCible,
    typeTravaux: "",
    siteId: null as string | null,
    budgetPrevu: "",
    budgetDepense: "",
    dateDebut: "",
    dateFin: "",
    clientId: "",
  });

  useEffect(() => {
    Promise.all([
      fetch(`/api/projets/${id}`).then((res) => {
        if (!res.ok) throw new Error("Projet introuvable");
        return res.json();
      }),
      fetch("/api/clients").then((res) => res.json()),
    ])
      .then(([projetData, clientsData]: [ProjetDetail, ClientOption[]]) => {
        setProjet(projetData);
        setClients(clientsData);
        populateForm(projetData);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Erreur"))
      .finally(() => setLoading(false));
  }, [id]);

  /** Recharge le projet après une action du cockpit (jalons ajoutés, faits, reportés). */
  async function rechargerProjet() {
    try {
      const res = await fetch(`/api/projets/${id}`);
      if (res.ok) setProjet((await res.json()) as ProjetDetail);
    } catch {
      // silencieux : la page garde son état précédent
    }
  }

  function populateForm(p: ProjetDetail) {
    setForm({
      titre: p.titre,
      description: p.description ?? "",
      statut: p.statut,
      typeClient: p.typeClient,
      categorieCible: p.categorieCible,
      typeTravaux: p.typeTravaux ?? "",
      siteId: p.siteId,
      budgetPrevu: p.budgetPrevu != null ? String(p.budgetPrevu) : "",
      budgetDepense: p.budgetDepense != null ? String(p.budgetDepense) : "",
      dateDebut: p.dateDebut ? p.dateDebut.slice(0, 10) : "",
      dateFin: p.dateFin ? p.dateFin.slice(0, 10) : "",
      clientId: p.clientId,
    });
  }

  async function handleSave() {
    setSaveError(null);
    if (!form.titre.trim()) {
      setSaveError("Le titre est requis.");
      return;
    }
    if (!form.clientId) {
      setSaveError("Sélectionnez un client.");
      return;
    }
    const budgetPrevu = form.budgetPrevu.trim() ? Number(form.budgetPrevu) : null;
    const budgetDepense = form.budgetDepense.trim() ? Number(form.budgetDepense) : null;
    if (budgetPrevu !== null && Number.isNaN(budgetPrevu)) {
      setSaveError("Budget prévu : valeur numérique invalide.");
      return;
    }
    if (budgetDepense !== null && Number.isNaN(budgetDepense)) {
      setSaveError("Budget dépensé : valeur numérique invalide.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/projets/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titre: form.titre.trim(),
          description: form.description.trim() || null,
          statut: form.statut,
          typeClient: form.typeClient,
          categorieCible: form.categorieCible,
          typeTravaux: form.typeTravaux.trim() || null,
          // Envoyé seulement s'il change : une ancienne adresse sans site reste intacte.
          ...(form.siteId !== projet?.siteId ? { siteId: form.siteId } : {}),
          budgetPrevu,
          budgetDepense,
          dateDebut: form.dateDebut ? new Date(form.dateDebut).toISOString() : null,
          dateFin: form.dateFin ? new Date(form.dateFin).toISOString() : null,
          clientId: form.clientId,
        }),
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(payload?.error ?? `Erreur ${res.status}`);
      }
      const updated: ProjetDetail = await res.json();
      setProjet(updated);
      populateForm(updated);
      setEditing(false);
      toast.success("Projet enregistré");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur inconnue";
      setSaveError(msg);
      toast.error("Impossible d'enregistrer le projet", { description: msg });
    } finally {
      setSaving(false);
    }
  }

  /* ─── Jalons : create / toggle / delete ───────────────── */

  async function handleCreateJalon() {
    setJalonError(null);
    if (!newJalonTitre.trim()) {
      setJalonError("Titre requis.");
      return;
    }
    if (!newJalonDate) {
      setJalonError("Échéance requise.");
      return;
    }
    setJalonCreating(true);
    try {
      const res = await fetch(`/api/projets/${id}/jalons`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titre: newJalonTitre.trim(),
          echeance: new Date(newJalonDate).toISOString(),
        }),
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(payload?.error ?? `Erreur ${res.status}`);
      }
      const created: Jalon = await res.json();
      setProjet((prev) =>
        prev
          ? {
              ...prev,
              jalons: [...prev.jalons, created].sort(
                (a, b) => +new Date(a.echeance) - +new Date(b.echeance)
              ),
            }
          : prev
      );
      setNewJalonTitre("");
      setNewJalonDate("");
    } catch (err) {
      setJalonError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setJalonCreating(false);
    }
  }

  async function handleToggleJalon(jalon: Jalon) {
    setJalonError(null);
    setJalonBusyId(jalon.id);
    // Optimistic update
    setProjet((prev) =>
      prev
        ? {
            ...prev,
            jalons: prev.jalons.map((j) =>
              j.id === jalon.id ? { ...j, fait: !j.fait } : j
            ),
          }
        : prev
    );
    try {
      const res = await fetch(`/api/jalons/${jalon.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fait: !jalon.fait }),
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(payload?.error ?? `Erreur ${res.status}`);
      }
    } catch (err) {
      // Rollback
      setProjet((prev) =>
        prev
          ? {
              ...prev,
              jalons: prev.jalons.map((j) =>
                j.id === jalon.id ? { ...j, fait: jalon.fait } : j
              ),
            }
          : prev
      );
      setJalonError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setJalonBusyId(null);
    }
  }

  /* ─── Documents : attach / detach ─────────────────────── */

  async function loadAvailableDocuments() {
    setDocsAvailableLoading(true);
    try {
      const res = await fetch("/api/documents");
      if (!res.ok) throw new Error(`Erreur ${res.status}`);
      const data: AvailableDocument[] = await res.json();
      setAvailableDocs(data);
    } catch (err) {
      setDocError(err instanceof Error ? err.message : "Erreur chargement documents");
    } finally {
      setDocsAvailableLoading(false);
    }
  }

  async function handleAttachDocument() {
    if (!selectedDocToAttach) return;
    setDocError(null);
    setDocAttaching(true);
    try {
      const res = await fetch(`/api/documents/${selectedDocToAttach}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projetId: id }),
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(payload?.error ?? `Erreur ${res.status}`);
      }
      const attached = availableDocs.find((d) => d.id === selectedDocToAttach);
      if (attached && projet) {
        const now = new Date().toISOString();
        setProjet({
          ...projet,
          documents: [
            {
              id: attached.id,
              titre: attached.titre,
              reference: attached.reference,
              type: attached.type,
              statut: attached.statut,
              clientNom: null,
              createdAt: now,
              updatedAt: now,
            },
            ...projet.documents,
          ],
        });
        setAvailableDocs((prev) =>
          prev.map((d) => (d.id === attached.id ? { ...d, projetId: id } : d))
        );
      }
      setSelectedDocToAttach("");
    } catch (err) {
      setDocError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setDocAttaching(false);
    }
  }

  async function handleDetachDocument(docId: string) {
    setDocError(null);
    setDocBusyId(docId);
    try {
      const res = await fetch(`/api/documents/${docId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projetId: null }),
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(payload?.error ?? `Erreur ${res.status}`);
      }
      setProjet((prev) =>
        prev
          ? { ...prev, documents: prev.documents.filter((d) => d.id !== docId) }
          : prev
      );
      setAvailableDocs((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, projetId: null } : d))
      );
    } catch (err) {
      setDocError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setDocBusyId(null);
    }
  }

  async function handleDeleteJalon(jalonId: string) {
    setJalonError(null);
    setJalonBusyId(jalonId);
    try {
      const res = await fetch(`/api/jalons/${jalonId}`, { method: "DELETE" });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(payload?.error ?? `Erreur ${res.status}`);
      }
      setProjet((prev) =>
        prev
          ? { ...prev, jalons: prev.jalons.filter((j) => j.id !== jalonId) }
          : prev
      );
    } catch (err) {
      setJalonError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setJalonBusyId(null);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/projets/${id}`, { method: "DELETE" });
      if (!res.ok) {
        await showApiError(res, "Impossible de supprimer le projet");
        setDeleting(false);
        return;
      }
      toast.success("Projet déplacé dans la corbeille");
      router.push("/dashboard/projets");
    } catch (err) {
      showNetworkError(err, "Impossible de supprimer le projet");
      setDeleting(false);
    }
  }

  function handleCancel() {
    if (projet) populateForm(projet);
    setSaveError(null);
    setEditing(false);
  }

  /* ─── Loading / Error states ───────────────────────── */

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-tk-text-faint" />
      </div>
    );
  }

  if (error || !projet) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <p className="text-red-400 text-sm">{error ?? "Projet introuvable"}</p>
        <Link href="/dashboard/projets">
          <Button variant="outline" size="sm" className="border-tk-border bg-tk-surface text-tk-text-secondary">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Retour aux projets
          </Button>
        </Link>
      </div>
    );
  }

  const progress = budgetProgress(projet.budgetPrevu, projet.budgetDepense);
  const jalonsComplete = projet.jalons.filter((j) => j.fait).length;
  const jalonsTotal = projet.jalons.length;
  const tauxAvancement = jalonsTotal > 0 ? Math.round((jalonsComplete / jalonsTotal) * 100) : 0;

  const inputClass =
    "w-full rounded-lg border border-tk-border bg-tk-surface px-3 py-2 text-sm text-tk-text focus:border-blue-500/50 focus:outline-none focus:ring-1 focus:ring-blue-500/30 transition-colors";
  const labelClass = "text-xs font-medium text-tk-text-muted mb-1.5 block";

  return (
    <div className="space-y-6 max-w-5xl">
      {/* ─── Action bar ─────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[11px] text-tk-text-faint">
          <span>Créé le {formatDate(projet.createdAt)}</span>
          <span className="text-tk-border">·</span>
          <span>Modifié le {formatDate(projet.updatedAt)}</span>
          {editing && (
            <>
              <span className="text-tk-border">·</span>
              <span className="font-medium text-amber-500">Mode édition</span>
            </>
          )}
        </div>
        <div className="flex gap-2">
          {editing ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleCancel}
                className="border-tk-border bg-tk-surface text-tk-text-secondary hover:bg-tk-hover"
              >
                <X className="mr-2 h-3.5 w-3.5" />
                Annuler
              </Button>
              <Button size="sm" onClick={handleSave} disabled={saving}>
                {saving ? (
                  <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="mr-2 h-3.5 w-3.5" />
                )}
                Enregistrer
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowDeleteConfirm(true)}
                className="border-red-500/20 bg-red-500/5 text-red-400 hover:bg-red-500/10 hover:text-red-300"
              >
                <Trash2 className="mr-2 h-3.5 w-3.5" />
                Supprimer
              </Button>
              <Button size="sm" onClick={() => setEditing(true)}>
                <Pencil className="mr-2 h-3.5 w-3.5" />
                Modifier
              </Button>
            </>
          )}
        </div>
      </div>

      {/* ─── Delete confirmation modal ───────────────── */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
            onClick={() => setShowDeleteConfirm(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="glass rounded-2xl p-6 max-w-sm mx-4"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-lg font-semibold text-tk-text mb-2">Supprimer ce projet ?</h3>
              <p className="text-sm text-tk-text-muted mb-6">
                Cette action est irréversible. Le projet{" "}
                <span className="text-tk-text font-medium">{projet.titre}</span> sera
                définitivement supprimé.
              </p>
              <div className="flex gap-2 justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="border-tk-border bg-tk-surface text-tk-text-secondary hover:bg-tk-hover"
                >
                  Annuler
                </Button>
                <Button
                  size="sm"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="bg-red-600 hover:bg-red-700 text-white"
                >
                  {deleting ? (
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="mr-2 h-3.5 w-3.5" />
                  )}
                  Supprimer
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── Cockpit d'affaire ───────────────────────── */}
      {!editing && (
        <AffaireCockpit
          projetId={projet.id}
          jalonsVersion={projet.jalons.map((j) => `${j.id}:${j.fait ? 1 : 0}:${j.echeance}`).join("|")}
          onJalonsChange={() => void rechargerProjet()}
        />
      )}

      {/* ─── Content ─────────────────────────────────── */}
      {editing ? (
        /* ─── Mode édition ──────────────────────────── */
        <motion.div
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass rounded-2xl p-6"
        >
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2 lg:col-span-3">
              <label className={labelClass}>Titre *</label>
              <input
                type="text"
                value={form.titre}
                onChange={(e) => setForm({ ...form, titre: e.target.value })}
                placeholder="Titre du projet"
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className={labelClass}>Description</label>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={3}
                placeholder="Description du projet..."
                className={cn(inputClass, "resize-none")}
              />
            </div>
            <div>
              <label className={labelClass}>Statut</label>
              <select
                value={form.statut}
                onChange={(e) => setForm({ ...form, statut: e.target.value as ProjetStatut })}
                className={inputClass}
              >
                <option value="EN_ATTENTE">En attente</option>
                <option value="EN_COURS">En cours</option>
                <option value="EN_PAUSE">En pause</option>
                <option value="TERMINE">Terminé</option>
                <option value="ANNULE">Annulé</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Type de client</label>
              <select
                value={form.typeClient}
                onChange={(e) => setForm({ ...form, typeClient: e.target.value as ClientType })}
                className={inputClass}
              >
                {form.typeClient === "PARTICULIER" && (
                  <option value="PARTICULIER" disabled>
                    Particulier (hérité)
                  </option>
                )}
                <option value="PROFESSIONNEL">Professionnel</option>
                <option value="COLLECTIVITE">Collectivité</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Catégorie de cible</label>
              <select
                value={form.categorieCible}
                onChange={(e) =>
                  setForm({ ...form, categorieCible: e.target.value as CategorieCible })
                }
                className={inputClass}
              >
                {form.categorieCible === "PARTICULIER" && (
                  <option value="PARTICULIER" disabled>
                    {CATEGORIE_CIBLE_LABELS.PARTICULIER}
                  </option>
                )}
                {CATEGORIES_CIBLE_B2B.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORIE_CIBLE_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Client *</label>
              <select
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value, siteId: null })}
                className={inputClass}
              >
                <option value="">Sélectionner un client</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom}
                    {c.prenom ? ` ${c.prenom}` : ""} ({TYPE_LABELS[c.type as ClientType] ?? c.type})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Type de travaux</label>
              <select
                value={form.typeTravaux}
                onChange={(e) => setForm({ ...form, typeTravaux: e.target.value })}
                className={inputClass}
              >
                <option value="">Sélectionner</option>
                {TYPES_TRAVAUX.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <p className={labelClass}>Site de chantier</p>
              <SitePicker
                clientId={form.clientId}
                value={form.siteId}
                onChange={(siteId) => setForm((f) => ({ ...f, siteId }))}
              />
            </div>
            <div>
              <label className={labelClass}>Budget prévu (EUR)</label>
              <input
                type="number"
                value={form.budgetPrevu}
                onChange={(e) => setForm({ ...form, budgetPrevu: e.target.value })}
                placeholder="Ex: 25000"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Budget dépensé (EUR)</label>
              <input
                type="number"
                value={form.budgetDepense}
                onChange={(e) => setForm({ ...form, budgetDepense: e.target.value })}
                placeholder="Ex: 12000"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Date de début</label>
              <input
                type="date"
                value={form.dateDebut}
                onChange={(e) => setForm({ ...form, dateDebut: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Date de fin</label>
              <input
                type="date"
                value={form.dateFin}
                onChange={(e) => setForm({ ...form, dateFin: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          {saveError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{saveError}</span>
            </div>
          )}
        </motion.div>
      ) : (
        /* ─── Mode lecture ─────────────────────────────── */
        <div className="grid gap-6 lg:grid-cols-3">
          {/* ─── Colonne principale ────────────────────── */}
          <div className="lg:col-span-2 space-y-6">
            {/* Informations du projet */}
            <div className="glass rounded-2xl p-6">
              <h2 className="text-sm font-semibold text-tk-text mb-4 flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-tk-text-faint" />
                Informations du projet
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <InfoRow icon={<FolderKanban className="h-4 w-4" />} label="Titre" value={projet.titre} />
                <InfoRow icon={<Briefcase className="h-4 w-4" />} label="Type de travaux" value={projet.typeTravaux ?? "\u2014"} />
                <InfoRow icon={<MapPin className="h-4 w-4" />} label="Site de chantier" value={[projet.siteNom, projet.adresseChantier].filter(Boolean).join(" — ") || "\u2014"} />
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 text-tk-text-faint">
                    <User className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-tk-text-faint">Client</p>
                    <Link
                      href={`/dashboard/contacts/${projet.client.id}`}
                      className="text-sm text-blue-400 hover:text-blue-300 hover:underline transition-colors"
                    >
                      {projet.client.nom}
                      {projet.client.prenom ? ` ${projet.client.prenom}` : ""}
                    </Link>
                  </div>
                </div>
                {projet.description && (
                  <div className="sm:col-span-2">
                    <p className="text-[10px] uppercase tracking-wider text-tk-text-faint mb-1">Description</p>
                    <p className="text-sm text-tk-text-secondary whitespace-pre-wrap leading-relaxed">
                      {projet.description}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Indicateurs énergétiques (Action 2) */}
            <IndicateursEnergetiquesBlock
              projetId={projet.id}
              indicateurs={projet.indicateursEnergetiques}
            />

            {/* Jalons */}
            <div className="glass rounded-2xl p-6">
              <h2 className="text-sm font-semibold text-tk-text mb-4 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-tk-text-faint" />
                Jalons
                {jalonsTotal > 0 && (
                  <span className="text-xs text-tk-text-faint font-normal ml-auto">
                    {jalonsComplete}/{jalonsTotal} terminé(s)
                  </span>
                )}
              </h2>

              {projet.jalons.length === 0 ? (
                <p className="text-sm text-tk-text-faint">Aucun jalon pour ce projet.</p>
              ) : (
                <div className="space-y-1">
                  {projet.jalons.map((jalon) => {
                    const busy = jalonBusyId === jalon.id;
                    return (
                      <div
                        key={jalon.id}
                        className="group flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-tk-hover/50"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleJalon(jalon)}
                          disabled={busy}
                          aria-label={jalon.fait ? "Marquer comme non fait" : "Marquer comme fait"}
                          className="focus-ring shrink-0 rounded-full p-0.5 text-tk-text-faint transition-colors hover:text-emerald-400 disabled:opacity-50"
                        >
                          {busy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : jalon.fait ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          ) : (
                            <Circle className="h-4 w-4" />
                          )}
                        </button>
                        <span
                          className={cn(
                            "flex-1 text-sm transition-colors",
                            jalon.fait
                              ? "text-tk-text-faint line-through"
                              : "text-tk-text-secondary"
                          )}
                        >
                          {jalon.titre}
                        </span>
                        <span className="shrink-0 text-xs text-tk-text-faint tabular-nums">
                          {formatDate(jalon.echeance)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteJalon(jalon.id)}
                          disabled={busy}
                          aria-label="Supprimer ce jalon"
                          className="focus-ring shrink-0 rounded-md p-1 text-tk-text-faint opacity-0 transition-opacity hover:text-red-400 group-hover:opacity-100 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Formulaire de création */}
              <div className="mt-4 flex flex-col gap-2 rounded-lg border border-tk-border/50 bg-tk-surface/40 p-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="mb-1 block text-[10px] uppercase tracking-wider text-tk-text-faint">
                    Nouveau jalon
                  </label>
                  <input
                    type="text"
                    value={newJalonTitre}
                    onChange={(e) => setNewJalonTitre(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !jalonCreating) handleCreateJalon();
                    }}
                    placeholder="Ex: Validation devis, réception chantier…"
                    className={inputClass}
                  />
                </div>
                <div className="sm:w-40">
                  <label className="mb-1 block text-[10px] uppercase tracking-wider text-tk-text-faint">
                    Échéance
                  </label>
                  <input
                    type="date"
                    value={newJalonDate}
                    onChange={(e) => setNewJalonDate(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <Button
                  size="sm"
                  onClick={handleCreateJalon}
                  disabled={jalonCreating}
                  className="sm:mb-0"
                >
                  {jalonCreating ? (
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="mr-2 h-3.5 w-3.5" />
                  )}
                  Ajouter
                </Button>
              </div>

              {jalonError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{jalonError}</span>
                </div>
              )}
            </div>

            {/* Devis liés */}
            <div className="glass rounded-2xl p-6">
              <h2 className="text-sm font-semibold text-tk-text mb-4 flex items-center gap-2">
                <FileText className="h-4 w-4 text-tk-text-faint" />
                Devis liés
                {projet.devis.length > 0 && (
                  <span className="text-xs text-tk-text-faint font-normal ml-auto">
                    {projet.devis.length} devis
                  </span>
                )}
              </h2>
              {projet.devis.length === 0 ? (
                <p className="text-sm text-tk-text-faint">Aucun devis lié à ce projet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-tk-border">
                        <th className="pb-2 text-left text-[10px] uppercase tracking-wider text-tk-text-faint font-medium">
                          N°
                        </th>
                        <th className="pb-2 text-left text-[10px] uppercase tracking-wider text-tk-text-faint font-medium">
                          Objet
                        </th>
                        <th className="pb-2 text-right text-[10px] uppercase tracking-wider text-tk-text-faint font-medium">
                          Montant HT
                        </th>
                        <th className="pb-2 text-right text-[10px] uppercase tracking-wider text-tk-text-faint font-medium">
                          TTC
                        </th>
                        <th className="pb-2 text-center text-[10px] uppercase tracking-wider text-tk-text-faint font-medium">
                          Statut
                        </th>
                        <th className="pb-2 text-right text-[10px] uppercase tracking-wider text-tk-text-faint font-medium">
                          Date
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {projet.devis.map((devis) => {
                        const ttc = devis.montantHT * (1 + devis.tauxTVA / 100);
                        return (
                          <tr key={devis.id} className="border-b border-tk-border/50 last:border-0">
                            <td className="py-2.5">
                              <Link
                                href={`/dashboard/devis/${devis.id}`}
                                className="text-blue-400 hover:text-blue-300 hover:underline transition-colors"
                              >
                                {devis.numero}
                              </Link>
                            </td>
                            <td className="py-2.5 text-tk-text-secondary">
                              {devis.objet ?? "\u2014"}
                            </td>
                            <td className="py-2.5 text-right text-tk-text-secondary">
                              {formatCurrency(devis.montantHT)}
                            </td>
                            <td className="py-2.5 text-right text-tk-text-secondary">
                              {formatCurrency(ttc)}
                            </td>
                            <td className="py-2.5 text-center">
                              <span
                                className={cn(
                                  "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium",
                                  DEVIS_STATUT_COLORS[devis.statut]
                                )}
                              >
                                {DEVIS_STATUT_LABELS[devis.statut]}
                              </span>
                            </td>
                            <td className="py-2.5 text-right text-tk-text-faint text-xs">
                              {formatDate(devis.dateEmis)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Documents joints */}
            <div className="glass rounded-2xl p-6">
              <h2 className="text-sm font-semibold text-tk-text mb-4 flex items-center gap-2">
                <Paperclip className="h-4 w-4 text-tk-text-faint" />
                Documents joints
                {projet.documents.length > 0 && (
                  <span className="text-xs text-tk-text-faint font-normal ml-auto">
                    {projet.documents.length} document(s)
                  </span>
                )}
              </h2>

              {projet.documents.length === 0 ? (
                <p className="text-sm text-tk-text-faint mb-4">
                  Aucun document rattaché à ce projet.
                </p>
              ) : (
                <div className="space-y-2 mb-4">
                  {projet.documents.map((doc) => {
                    const DocIcon = DOC_TYPE_ICON[doc.type] ?? FileText;
                    const busy = docBusyId === doc.id;
                    return (
                      <div
                        key={doc.id}
                        className="group flex items-center gap-3 rounded-lg border border-tk-border/50 bg-tk-surface/40 px-3 py-2.5 transition-colors hover:border-tk-border"
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10">
                          <DocIcon className="h-4 w-4 text-blue-400" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/dashboard/documents?doc=${doc.id}`}
                            className="block truncate text-sm text-tk-text-secondary transition-colors hover:text-blue-400"
                          >
                            {doc.titre}
                          </Link>
                          <p className="truncate text-[11px] text-tk-text-faint">
                            {DOC_TYPE_LABEL[doc.type]} · {doc.reference}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                            DOC_STATUT_COLORS[doc.statut]
                          )}
                        >
                          {DOC_STATUT_LABEL[doc.statut]}
                        </span>
                        <Link
                          href={`/dashboard/documents?doc=${doc.id}`}
                          aria-label="Ouvrir le document"
                          className="focus-ring shrink-0 rounded-md p-1.5 text-tk-text-faint transition-colors hover:text-blue-400"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDetachDocument(doc.id)}
                          disabled={busy}
                          aria-label="Détacher ce document"
                          title="Détacher ce document du projet"
                          className="focus-ring shrink-0 rounded-md p-1.5 text-tk-text-faint opacity-0 transition-opacity hover:text-red-400 group-hover:opacity-100 disabled:opacity-50"
                        >
                          {busy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Link2Off className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Rattacher un document existant */}
              <div className="flex flex-col gap-2 rounded-lg border border-tk-border/50 bg-tk-surface/40 p-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="mb-1 block text-[10px] uppercase tracking-wider text-tk-text-faint">
                    Rattacher un document existant
                  </label>
                  <select
                    value={selectedDocToAttach}
                    onChange={(e) => setSelectedDocToAttach(e.target.value)}
                    onFocus={() => {
                      if (availableDocs.length === 0) loadAvailableDocuments();
                    }}
                    className={inputClass}
                  >
                    <option value="">
                      {docsAvailableLoading
                        ? "Chargement…"
                        : "Sélectionner un document…"}
                    </option>
                    {availableDocs
                      .filter((d) => d.projetId !== id)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {DOC_TYPE_LABEL[d.type]} · {d.titre} ({d.reference})
                          {d.projetId ? " — déjà rattaché à un autre projet" : ""}
                        </option>
                      ))}
                  </select>
                </div>
                <Button
                  size="sm"
                  onClick={handleAttachDocument}
                  disabled={!selectedDocToAttach || docAttaching}
                >
                  {docAttaching ? (
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Paperclip className="mr-2 h-3.5 w-3.5" />
                  )}
                  Rattacher
                </Button>
                <Link href="/dashboard/documents">
                  <Button
                    variant="outline"
                    size="sm"
                    className="border-tk-border bg-tk-surface text-tk-text-secondary hover:bg-tk-hover"
                  >
                    <Plus className="mr-2 h-3.5 w-3.5" />
                    Nouveau
                  </Button>
                </Link>
              </div>

              {docError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{docError}</span>
                </div>
              )}
            </div>

            {/* Aides financières */}
            <div className="glass rounded-2xl p-6">
              <h2 className="text-sm font-semibold text-tk-text mb-4 flex items-center gap-2">
                <BadgeEuro className="h-4 w-4 text-tk-text-faint" />
                Aides financières
                {projet.aides.length > 0 && (
                  <span className="text-xs text-tk-text-faint font-normal ml-auto">
                    {projet.aides.length} aide(s)
                  </span>
                )}
              </h2>
              {projet.aides.length === 0 ? (
                <p className="text-sm text-tk-text-faint">Aucune aide financière enregistrée.</p>
              ) : (
                <div className="space-y-3">
                  {projet.aides.map((aide) => (
                    <div
                      key={aide.id}
                      className="flex items-center gap-3 rounded-lg border border-tk-border/50 px-4 py-3"
                    >
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-medium",
                          AIDE_TYPE_COLORS[aide.type] ?? AIDE_TYPE_COLORS.AUTRE
                        )}
                      >
                        {AIDE_TYPE_LABELS[aide.type] ?? "Autre (hérité)"}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-tk-text-secondary truncate">{aide.nom}</p>
                        {aide.numeroDossier && (
                          <p className="text-xs text-tk-text-faint">Dossier : {aide.numeroDossier}</p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium text-tk-text">
                          {formatCurrency(aide.montant)}
                        </p>
                        <p className="text-[10px] text-tk-text-faint uppercase">{aide.statut}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ─── Barre latérale ──────────────────────────── */}
          <div className="space-y-6">
            {/* Statut & Budget */}
            <div className="glass rounded-2xl p-6">
              <h2 className="text-sm font-semibold text-tk-text mb-4 flex items-center gap-2">
                <Euro className="h-4 w-4 text-tk-text-faint" />
                Statut & Budget
              </h2>
              <div className="space-y-4">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-tk-text-faint mb-1">Statut</p>
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
                      STATUT_COLORS[projet.statut]
                    )}
                  >
                    {STATUT_LABELS[projet.statut]}
                  </span>
                </div>
                <InfoRow
                  icon={<Euro className="h-4 w-4" />}
                  label="Budget prévu"
                  value={formatCurrency(projet.budgetPrevu)}
                />
                <InfoRow
                  icon={<Euro className="h-4 w-4" />}
                  label="Budget dépensé"
                  value={formatCurrency(projet.budgetDepense)}
                />
                {/* Progress bar */}
                {projet.budgetPrevu && projet.budgetPrevu > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-[10px] uppercase tracking-wider text-tk-text-faint">
                        Consommation budget
                      </p>
                      <span className="text-xs text-tk-text-secondary font-medium">{progress}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-tk-hover overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          progress > 90
                            ? "bg-red-500"
                            : progress > 70
                              ? "bg-amber-500"
                              : "bg-emerald-500"
                        )}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                )}
                {/* Taux d'avancement */}
                {jalonsTotal > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-[10px] uppercase tracking-wider text-tk-text-faint">
                        Avancement
                      </p>
                      <span className="text-xs text-tk-text-secondary font-medium">
                        {tauxAvancement}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-tk-hover overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-500 transition-all duration-500"
                        style={{ width: `${tauxAvancement}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Client */}
            <div className="glass rounded-2xl p-6">
              <h2 className="text-sm font-semibold text-tk-text mb-4 flex items-center gap-2">
                <User className="h-4 w-4 text-tk-text-faint" />
                Client
              </h2>
              <div className="space-y-3">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-tk-text-faint">Nom</p>
                  <Link
                    href={`/dashboard/contacts/${projet.client.id}`}
                    className="text-sm text-blue-400 hover:text-blue-300 hover:underline transition-colors"
                  >
                    {projet.client.nom}
                    {projet.client.prenom ? ` ${projet.client.prenom}` : ""}
                  </Link>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-tk-text-faint">Email</p>
                  <p className="text-sm text-tk-text-secondary">
                    {projet.client.email ?? "\u2014"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-tk-text-faint">Téléphone</p>
                  <p className="text-sm text-tk-text-secondary">
                    {projet.client.telephone ?? "\u2014"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-tk-text-faint mb-1">Type</p>
                  <span className="inline-block rounded-full bg-tk-hover px-2.5 py-1 text-xs text-tk-text-secondary">
                    {TYPE_LABELS[projet.client.type as ClientType] ?? projet.client.type}
                  </span>
                </div>
              </div>
            </div>

            {/* Dates */}
            <div className="glass rounded-2xl p-6">
              <h2 className="text-sm font-semibold text-tk-text mb-4 flex items-center gap-2">
                <Calendar className="h-4 w-4 text-tk-text-faint" />
                Dates
              </h2>
              <div className="space-y-3">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-tk-text-faint">Date de début</p>
                  <p className="text-sm text-tk-text-secondary">{formatDate(projet.dateDebut)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-tk-text-faint">Date de fin</p>
                  <p className="text-sm text-tk-text-secondary">{formatDate(projet.dateFin)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-tk-text-faint">Créé le</p>
                  <p className="text-sm text-tk-text-secondary">{formatDate(projet.createdAt)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-tk-text-faint">Dernière modification</p>
                  <p className="text-sm text-tk-text-secondary">{formatDate(projet.updatedAt)}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Bloc "Indicateurs énergétiques" — lit le dernier Calcul DPE/DEPERDITIONS du projet.
 *  Empty state si aucun calcul, sinon 3 KPIs (DPE, GES, H total) + lien détail. */
function IndicateursEnergetiquesBlock({
  projetId,
  indicateurs,
}: {
  projetId: string;
  indicateurs: IndicateursEnergetiques | null;
}) {
  const empty = !indicateurs || (
    !indicateurs.classeDpe &&
    !indicateurs.classeGes &&
    indicateurs.hTotalWK === null
  );

  return (
    <div className="glass rounded-2xl p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Gauge className="h-4 w-4 text-tk-text-faint" />
          <h2 className="text-sm font-semibold text-tk-text">Indicateurs énergétiques</h2>
          {indicateurs?.calculeLe && (
            <span className="ml-2 text-[11px] text-tk-text-faint">
              · calculé le {formatDate(indicateurs.calculeLe)}
              {indicateurs.moteurVersion ? ` · ${indicateurs.moteurVersion}` : ""}
            </span>
          )}
        </div>
        <Link
          href={`/dashboard/projets/${projetId}/calcul`}
          className="focus-ring inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs text-tk-text-faint transition-colors hover:bg-tk-hover hover:text-tk-text"
        >
          Voir le détail
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {empty ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-tk-border/60 bg-tk-surface/30 p-5 text-sm text-tk-text-secondary">
          <div className="flex items-center gap-2 text-tk-text">
            <Zap className="h-4 w-4 text-tk-text-faint" />
            <span className="font-medium">Aucun calcul énergétique</span>
          </div>
          <p className="text-tk-text-faint">
            Renseigne le bâti et les systèmes du projet, puis lance le moteur thermique
            pour générer un DPE et les déperditions.
          </p>
          <Link
            href={`/dashboard/projets/${projetId}/calcul`}
            className="focus-ring inline-flex items-center gap-1.5 rounded-lg bg-tk-accent px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
          >
            Lancer un calcul
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <IndicateurDpeCard
            icon={<Zap className="h-3.5 w-3.5" />}
            label="Classe DPE"
            classe={indicateurs!.classeDpe}
            colorMap={DPE_COLORS}
            sub={
              indicateurs!.cepKwhM2 !== null
                ? `${Math.round(indicateurs!.cepKwhM2)} kWh EP/m²·an`
                : "—"
            }
          />
          <IndicateurDpeCard
            icon={<Leaf className="h-3.5 w-3.5" />}
            label="Classe GES"
            classe={indicateurs!.classeGes}
            colorMap={GES_COLORS}
            sub={
              indicateurs!.gesKgM2 !== null
                ? `${Math.round(indicateurs!.gesKgM2)} kg CO₂e/m²·an`
                : "—"
            }
          />
          <div className="flex flex-col gap-2 rounded-xl border border-tk-border/60 bg-tk-surface/40 p-4">
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-tk-text-faint">
              <Activity className="h-3.5 w-3.5" />
              Déperditions
            </div>
            {indicateurs!.hTotalWK !== null ? (
              <>
                <div className="text-2xl font-semibold tabular-nums text-tk-text">
                  {Math.round(indicateurs!.hTotalWK)}
                  <span className="ml-1 text-xs font-normal text-tk-text-faint">W/K</span>
                </div>
                <div className="text-xs text-tk-text-faint">
                  {indicateurs!.pertesTBaseW !== null
                    ? `${Math.round(indicateurs!.pertesTBaseW).toLocaleString("fr-FR")} W à T base`
                    : "H total du bâti"}
                </div>
              </>
            ) : (
              <div className="text-sm text-tk-text-faint">Non calculé</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function IndicateurDpeCard({
  icon,
  label,
  classe,
  colorMap,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  classe: ClasseDpe | null;
  colorMap: Record<ClasseDpe, string>;
  sub: string;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-tk-border/60 bg-tk-surface/40 p-4">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-tk-text-faint">
        {icon}
        {label}
      </div>
      <div className="flex items-center gap-3">
        {classe ? (
          <span
            className={cn(
              "inline-flex h-10 w-10 items-center justify-center rounded-lg text-xl font-bold tabular-nums shadow-sm",
              colorMap[classe],
            )}
            aria-label={`Classe ${classe}`}
          >
            {classe}
          </span>
        ) : (
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-tk-surface text-xl font-bold text-tk-text-faint">
            —
          </span>
        )}
        <div className="text-xs text-tk-text-secondary">{sub}</div>
      </div>
    </div>
  );
}

/** Ligne d'information réutilisable */
function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 text-tk-text-faint">{icon}</div>
      <div>
        <p className="text-[10px] uppercase tracking-wider text-tk-text-faint">{label}</p>
        <p className="text-sm text-tk-text-secondary">{value}</p>
      </div>
    </div>
  );
}
