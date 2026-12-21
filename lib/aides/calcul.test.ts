import { describe, it, expect } from "vitest";
import { calculerAides, type Geste } from "./index";

describe("calculerAides — geste isolation murs ITE", () => {
  const gestes: Geste[] = [{ code: "ISOLATION_MURS_ITE", quantite: 100, coutHT: 20000 }];

  it("calcule la prime CEE 12 €/m² × 100 m² = 1 200 €", () => {
    const r = calculerAides(gestes);
    const cee = r.lignes.find((l) => l.type === "CEE" && l.geste === "ISOLATION_MURS_ITE");
    expect(cee?.montant).toBe(1200);
    expect(cee?.base).toBe("12 €/m² × 100 m²");
  });

  it("applique TVA réduite 5,5% sur gestes éligibles (économie ≈ 14,5% du HT)", () => {
    const r = calculerAides(gestes);
    const tva = r.lignes.find((l) => l.type === "TVA_REDUITE");
    expect(tva).toBeDefined();
    expect(tva!.montant).toBeCloseTo(2900, 0); // 20000 × (0.20 − 0.055)
  });

  it("ne produit que des lignes d'aides B2B (CEE, TVA, Éco-PTZ)", () => {
    const r = calculerAides([
      ...gestes,
      { code: "PAC_AIR_EAU", quantite: 1, coutHT: 14000 },
    ]);
    for (const l of r.lignes) {
      expect(["CEE", "TVA_REDUITE", "ECO_PTZ"]).toContain(l.type);
    }
  });
});

describe("calculerAides — forfaits CEE", () => {
  it("PAC air/eau : forfait 2 500 €", () => {
    const r = calculerAides([{ code: "PAC_AIR_EAU", quantite: 1, coutHT: 14000 }]);
    const cee = r.lignes.find((l) => l.type === "CEE" && l.geste === "PAC_AIR_EAU");
    expect(cee?.montant).toBe(2500);
    expect(cee?.base).toContain("Forfait");
  });

  it("aucune ligne CEE pour un geste sans fiche (menuiseries)", () => {
    const r = calculerAides([{ code: "MENUISERIES", quantite: 10, coutHT: 8000 }]);
    expect(r.lignes.find((l) => l.type === "CEE")).toBeUndefined();
  });
});

describe("calculerAides — Eco-PTZ", () => {
  it("plafond 15 000 € pour 1 action", () => {
    const r = calculerAides([{ code: "ISOLATION_MURS_ITE", quantite: 50, coutHT: 10000 }]);
    expect(r.ecoPtzMax).toBe(15000);
  });

  it("plafond 30 000 € pour 3 actions", () => {
    const r = calculerAides([
      { code: "ISOLATION_MURS_ITE", quantite: 50, coutHT: 10000 },
      { code: "ISOLATION_COMBLES", quantite: 80, coutHT: 4000 },
      { code: "PAC_AIR_EAU", quantite: 1, coutHT: 14000 },
    ]);
    expect(r.ecoPtzMax).toBe(30000);
  });

  it("ignore l'audit énergétique du compte d'actions", () => {
    const r = calculerAides([
      { code: "AUDIT_ENERGETIQUE", quantite: 1, coutHT: 800 },
      { code: "ISOLATION_MURS_ITE", quantite: 50, coutHT: 10000 },
    ]);
    expect(r.ecoPtzMax).toBe(15000); // 1 action seulement, pas 2
  });
});

describe("calculerAides — invariants", () => {
  it("reste à charge = TTC − total aides, ≥ 0", () => {
    const r = calculerAides([
      { code: "ISOLATION_MURS_ITE", quantite: 100, coutHT: 20000 },
      { code: "PAC_AIR_EAU", quantite: 1, coutHT: 14000 },
    ]);
    expect(r.resteACharge).toBe(r.coutTravauxTTC - r.totalAides);
    expect(r.resteACharge).toBeGreaterThanOrEqual(0);
  });

  it("aucun geste = aucune aide, reste à charge = 0", () => {
    const r = calculerAides([]);
    expect(r.coutTravauxHT).toBe(0);
    expect(r.totalAides).toBe(0);
    expect(r.resteACharge).toBe(0);
    expect(r.lignes.length).toBe(0);
  });
});
