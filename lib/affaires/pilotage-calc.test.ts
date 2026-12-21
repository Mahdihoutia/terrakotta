import { describe, expect, it } from "vitest";
import { aRelancer } from "./synthese";
import {
  calculerPipeline,
  calculerPlanning,
  calculerPortefeuilleCee,
  etapeCee,
  type AffairePilotage,
} from "./pilotage-calc";

const NOW = new Date("2027-01-15T10:00:00Z");

function affaire(p: Partial<AffairePilotage>): AffairePilotage {
  return {
    id: p.id ?? "a",
    titre: p.titre ?? "Affaire",
    clientNom: "Copro",
    statut: "EN_COURS",
    phase: "ETUDE",
    budgetPrevu: null,
    devisSigneHT: 0,
    aides: [],
    dateDebut: null,
    dateFin: null,
    ...p,
  };
}

describe("calculerPipeline", () => {
  it("compte et valorise par phase, devis signé prioritaire sur le budget", () => {
    const etapes = calculerPipeline([
      affaire({ id: "1", phase: "ETUDE", budgetPrevu: 50000 }),
      affaire({ id: "2", phase: "ETUDE", budgetPrevu: 80000, devisSigneHT: 70000 }),
      affaire({ id: "3", phase: "TRAVAUX", budgetPrevu: 10000, statut: "ANNULE" }),
    ]);
    const etude = etapes.find((e) => e.phase === "ETUDE");
    expect(etude).toMatchObject({ nombre: 2, montant: 120000 });
    expect(etapes.find((e) => e.phase === "TRAVAUX")?.nombre).toBe(0);
    expect(etapes).toHaveLength(8);
  });
});

describe("portefeuille CEE", () => {
  it("classe les aides selon leur statut et la phase de l'affaire", () => {
    expect(etapeCee("EN_ATTENTE", "ETUDE")).toBe("ESTIME");
    expect(etapeCee("EN_ATTENTE", "TRAVAUX")).toBe("ENGAGE");
    expect(etapeCee("EN_INSTRUCTION", "DOSSIER_CEE")).toBe("DEPOSE");
    expect(etapeCee("ACCORDE", "DOSSIER_CEE")).toBe("VALIDE");
    expect(etapeCee("REFUSE", "DOSSIER_CEE")).toBeNull();
  });

  it("additionne MWhc et euros par étape", () => {
    const postes = calculerPortefeuilleCee([
      affaire({
        phase: "TRAVAUX",
        aides: [{ type: "CEE", statut: "EN_ATTENTE", kwhCumac: 5840000, prixUnitaire: 7, montant: null }],
      }),
      affaire({
        id: "b",
        phase: "SOLDE",
        aides: [{ type: "CEE", statut: "VERSE", kwhCumac: 1000000, prixUnitaire: null, montant: 6500 }],
      }),
    ]);
    const engage = postes.find((p) => p.etape === "ENGAGE");
    expect(engage?.mwhc).toBe(5840);
    expect(engage?.montant).toBeCloseTo(40880);
    expect(postes.find((p) => p.etape === "VERSE")).toMatchObject({ mwhc: 1000, montant: 6500, dossiers: 1 });
  });
});

describe("calculerPlanning", () => {
  it("place les chantiers dans une fenêtre de 6 mois et liste les engagés sans dates", () => {
    const planning = calculerPlanning(
      [
        affaire({ id: "c1", phase: "TRAVAUX", dateDebut: "2027-02-01T00:00:00Z", dateFin: "2027-03-01T00:00:00Z" }),
        affaire({ id: "c2", phase: "OFFRE_SIGNEE" }),
        affaire({ id: "c3", phase: "ETUDE" }),
        affaire({ id: "c4", phase: "TRAVAUX", dateDebut: "2026-01-01T00:00:00Z", dateFin: "2026-02-01T00:00:00Z" }),
      ],
      NOW,
    );
    expect(planning.mois).toHaveLength(6);
    expect(planning.barres.map((b) => b.id)).toEqual(["c1"]);
    expect(planning.barres[0].gauche).toBeGreaterThan(planning.aujourdhui);
    expect(planning.sansDates.map((s) => s.id)).toEqual(["c2"]);
  });
});

describe("aRelancer", () => {
  it("relance au-delà de 30 jours ou sans échange, jamais un compte perdu", () => {
    expect(aRelancer({ dernierEchange: null }, "QUALIFIE", NOW)).toBe(true);
    expect(aRelancer({ dernierEchange: "2026-12-01T00:00:00Z" }, "QUALIFIE", NOW)).toBe(true);
    expect(aRelancer({ dernierEchange: "2027-01-10T00:00:00Z" }, "QUALIFIE", NOW)).toBe(false);
    expect(aRelancer({ dernierEchange: null }, "PERDU", NOW)).toBe(false);
  });
});
