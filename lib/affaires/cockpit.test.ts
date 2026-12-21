import { describe, expect, it } from "vitest";
import { calculerAlertes, calculerFinances, prochaineAction, type JalonLite } from "./cockpit";
import { fusionnerPieces, piecesPourFiche } from "./pieces";

const NOW = new Date("2027-01-15T10:00:00Z");

function jalon(titre: string, echeance: string, fait = false): JalonLite {
  return { id: titre, titre, echeance: `${echeance}T00:00:00.000Z`, fait, phase: null };
}

describe("piecesPourFiche", () => {
  it("ajoute l'étude de dimensionnement et le non-cumul pour BAR-TH-179", () => {
    const codes = piecesPourFiche("bar-th-179").map((p) => p.code);
    expect(codes[0]).toBe("ETUDE_DIMENSIONNEMENT");
    expect(codes).toContain("NON_CUMUL_169");
    expect(codes).toContain("ATTESTATION_HONNEUR");
  });

  it("reste générique sans fiche", () => {
    const codes = piecesPourFiche(null).map((p) => p.code);
    expect(codes).not.toContain("ETUDE_DIMENSIONNEMENT");
    expect(codes).toContain("DEVIS_SIGNE");
  });
});

describe("prochaineAction", () => {
  it("prend le jalon ouvert le plus proche, retard compris", () => {
    const j = prochaineAction([
      jalon("B", "2027-02-01"),
      jalon("A", "2027-01-10"),
      jalon("Fait", "2027-01-01", true),
    ]);
    expect(j?.titre).toBe("A");
  });

  it("renvoie null sans jalon ouvert", () => {
    expect(prochaineAction([jalon("Fait", "2027-01-01", true)])).toBeNull();
  });
});

describe("calculerAlertes", () => {
  const base = {
    phase: "TRAVAUX" as const,
    phaseDepuis: "2027-01-10T00:00:00.000Z",
    statut: "EN_COURS",
    intervenants: [{ role: "INSTALLATEUR" }, { role: "OBLIGE" }],
    maintenant: NOW,
  };

  it("signale une offre CEE signée après le devis", () => {
    const pieces = fusionnerPieces("BAR-TH-179", [
      { code: "CADRE_CONTRIBUTION", statut: "RECUE", dateDocument: new Date("2026-11-10"), commentaire: null },
      { code: "DEVIS_SIGNE", statut: "RECUE", dateDocument: new Date("2026-11-03"), commentaire: null },
    ]);
    const alertes = calculerAlertes({ ...base, jalons: [jalon("X", "2027-02-01")], pieces });
    const a = alertes.find((x) => x.code === "DATES_CADRE_CONTRIBUTION_DEVIS_SIGNE");
    expect(a?.niveau).toBe("danger");
    expect(alertes[0].niveau).toBe("danger");
  });

  it("compte les pièces attendues à la phase courante seulement", () => {
    const pieces = fusionnerPieces("BAR-TH-179", []);
    const alertes = calculerAlertes({ ...base, jalons: [jalon("X", "2027-02-01")], pieces });
    const a = alertes.find((x) => x.code === "PIECES_MANQUANTES");
    // Étude + offre CEE + devis + RGE + fiches techniques = 5 (la réception n'est pas encore attendue)
    expect(a?.message).toContain("5 pièces");
  });

  it("signale jalon en retard, phase trop longue et absence d'intervenants", () => {
    const alertes = calculerAlertes({
      ...base,
      phase: "OFFRE_SIGNEE",
      phaseDepuis: "2026-11-01T00:00:00.000Z",
      intervenants: [],
      jalons: [jalon("Relancer le syndic", "2027-01-05")],
      pieces: [],
    });
    const codes = alertes.map((a) => a.code);
    expect(codes).toContain("JALONS_RETARD");
    expect(codes).toContain("PHASE_LONGUE");
    expect(codes).toContain("SANS_INSTALLATEUR");
    expect(codes).toContain("SANS_OBLIGE");
  });

  it("ne remonte rien pour une affaire annulée", () => {
    expect(
      calculerAlertes({ ...base, statut: "ANNULE", jalons: [jalon("X", "2026-01-01")], pieces: [] }),
    ).toEqual([]);
  });
});

describe("calculerFinances", () => {
  it("agrège devis signés, factures, encaissements et primes CEE", () => {
    const f = calculerFinances({
      budgetPrevu: 200000,
      devis: [
        { statut: "ACCEPTE", montantHT: 186400 },
        { statut: "REFUSE", montantHT: 90000 },
      ],
      factures: [
        { statut: "PAYEE", montantHT: 55900 },
        { statut: "EMISE", montantHT: 30000 },
        { statut: "BROUILLON", montantHT: 10000 },
      ],
      aides: [
        { type: "CEE", statut: "DEPOSE", montant: null, kwhCumac: 5840000, prixUnitaire: 7 },
        { type: "CEE", statut: "REFUSE", montant: 1000, kwhCumac: 100000, prixUnitaire: 7 },
      ],
    });
    expect(f.devisSigneHT).toBe(186400);
    expect(f.factureHT).toBe(85900);
    expect(f.encaisseHT).toBe(55900);
    expect(f.volumeCeeMWhc).toBe(5840);
    expect(f.primeEstimee).toBeCloseTo(40880);
    expect(f.primeVersee).toBe(0);
  });
});
