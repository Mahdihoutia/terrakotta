const EUR = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const NOMBRE = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const DATE_COURTE = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short" });
const DATE_LONGUE = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", year: "numeric" });

export function eur(v: number | null | undefined): string {
  return v == null ? "—" : EUR.format(v);
}

export function nombre(v: number): string {
  return NOMBRE.format(v);
}

/** « 14 janv. » si l'année est la courante, sinon « 14 janv. 2026 ». */
export function dateCourte(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.getFullYear() === new Date().getFullYear() ? DATE_COURTE.format(d) : DATE_LONGUE.format(d);
}

/** « aujourd'hui », « hier », « dans 3 j », « il y a 5 j ». */
export function relatif(iso: string): string {
  const jour = 86_400_000;
  const debut = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const ecart = Math.round((debut(new Date(iso)) - debut(new Date())) / jour);
  if (ecart === 0) return "aujourd'hui";
  if (ecart === -1) return "hier";
  if (ecart === 1) return "demain";
  return ecart > 0 ? `dans ${ecart} j` : `il y a ${-ecart} j`;
}

/** Date du jour au format AAAA-MM-JJ (champ <input type="date">). */
export function aujourdhuiIso(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export async function lireErreur(res: Response, defaut: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string; issues?: { message: string }[] };
    return body.issues?.[0]?.message ?? body.error ?? defaut;
  } catch {
    return defaut;
  }
}

export const champClass =
  "h-9 w-full rounded-lg border border-tk-border bg-tk-input px-3 text-[13px] text-tk-text placeholder:text-tk-text-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-tk-primary/40";

export const carteClass = "glass rounded-2xl p-5";

export const titreCarteClass = "text-[13px] font-semibold text-tk-text flex items-center gap-2";
