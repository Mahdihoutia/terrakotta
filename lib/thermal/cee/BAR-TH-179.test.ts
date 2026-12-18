import { describe, it, expect } from "vitest";
import {
  calculer,
  calculerCee,
  checkEligibilite,
  applicationReputee,
  scopFromEtas,
  type BarTh179Inputs,
} from "./BAR-TH-179";

const base: BarTh179Inputs = {
  methode: "BIN",
  surfaceChauffee: 2400,
  nbAppartementsChauffes: 40,
  zoneClimatique: "H1a — Nord",
  batimentPlusDeDeuxAns: true,
  nbNiveaux: 5,
  isolationMurs: "Non isolés",
  isolationToiture: "Combles perdus isolés",
  typeVitrage: "Double vitrage ancien (avant 2000)",
  typeGenerateurExistant: "Chaudière standard",
  energieExistante: "Gaz naturel",
  emetteurs: "Radiateurs moyenne température (régime 55/45 °C)",
  usage: "CHAUFFAGE",
  tempDepart: 55,
  pacs: [{ prated: 120, etas: 135 }],
  typeAppoint: "CHAUDIERE_CONSERVEE",
  puissanceChaufferieApres: 250,
};

describe("BAR-TH-179 — PAC collective air/eau", () => {
  it("application réputée selon émetteurs et usage (§3)", () => {
    expect(applicationReputee("Plancher chauffant", "CHAUFFAGE")).toBe("BT");
    expect(applicationReputee("Ventilo-convecteurs à eau", "CHAUFFAGE")).toBe("BT");
    expect(applicationReputee("Radiateurs dits « basse température » (régime 45/35 °C)", "CHAUFFAGE")).toBe("MT_HT");
    expect(applicationReputee("Solution mixte (ex. radiateurs + plancher chauffant)", "CHAUFFAGE")).toBe("MT_HT");
    expect(applicationReputee("Plancher chauffant", "CHAUFFAGE_ECS")).toBe("MT_HT");
  });

  it("forfait × N × R — R = 1 si ΣPrated ≥ 40 % chaufferie", () => {
    const cee = calculerCee(base);
    expect(cee.classeRetenue?.id).toBe("C126");
    expect(cee.forfaitParAppartement).toBe(107_000);
    expect(cee.facteurR).toBe(1);
    expect(cee.cumacKWh).toBe(107_000 * 40);
  });

  it("R = ratio si ΣPrated < 40 % de la chaufferie", () => {
    const cee = calculerCee({ ...base, puissanceChaufferieApres: 400 });
    expect(cee.facteurR).toBeCloseTo(0.3, 5);
    expect(cee.cumacKWh).toBeCloseTo(107_000 * 40 * 0.3, 0);
  });

  it("chauffage + ECS en H2, ηs ≥ 190 %", () => {
    const cee = calculerCee({ ...base, zoneClimatique: "H2b — Ouest", usage: "CHAUFFAGE_ECS", pacs: [{ prated: 120, etas: 195 }] });
    expect(cee.forfaitParAppartement).toBe(148_000);
  });

  it("PAC de classes différentes → forfait le plus faible", () => {
    const cee = calculerCee({ ...base, pacs: [{ prated: 60, etas: 180 }, { prated: 60, etas: 115 }] });
    expect(cee.forfaitParAppartement).toBe(100_000);
  });

  it("bloquant : ηs < 126 % en application BT", () => {
    const issues = checkEligibilite({ ...base, emetteurs: "Plancher chauffant", pacs: [{ prated: 120, etas: 120 }] });
    expect(issues.some((i) => i.code === "ETAS_SEUIL")).toBe(true);
    expect(calculerCee({ ...base, emetteurs: "Plancher chauffant", pacs: [{ prated: 120, etas: 120 }] }).cumacKWh).toBe(0);
  });

  it("bloquant : Prated > 400 kW", () => {
    const issues = checkEligibilite({ ...base, pacs: [{ prated: 450, etas: 135 }] });
    expect(issues.some((i) => i.code === "PRATED_MAX")).toBe(true);
  });

  it("bloquant : BT déclarée avec radiateurs", () => {
    const issues = checkEligibilite({ ...base, applicationDeclaree: "BT", pacs: [{ prated: 120, etas: 140 }] });
    expect(issues.some((i) => i.code === "APPLICATION")).toBe(true);
  });

  it("SCOP dérivé de ηs (UE 813/2013)", () => {
    expect(scopFromEtas(126)).toBeCloseTo(3.225, 3);
  });

  it("étude : déperditions, couverture BIN entre 0 et 1, gain > 0", () => {
    const r = calculer(base);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.deperditionsTotales).toBeGreaterThan(0);
    expect(r.value.tauxCouverture).toBeGreaterThan(0);
    expect(r.value.tauxCouverture).toBeLessThanOrEqual(1);
    expect(r.value.gainMwh).toBeGreaterThan(0);
    expect(r.value.cumacKWh).toBe(107_000 * 40);
    expect(r.value.detailMethode).toContain("BAR-TH-179");
  });

  it("PAC sous-dimensionnée → bivalence et couverture < 100 %", () => {
    const r = calculer({ ...base, pacs: [{ prated: 40, etas: 135 }] });
    if (!r.ok) throw new Error("ko");
    expect(r.value.pointBivalence).not.toBeNull();
    expect(r.value.tauxCouverture).toBeLessThan(1);
  });

  it("déperditions saisies prioritaires", () => {
    const r = calculer({ ...base, deperditionsSaisies: 150 });
    if (!r.ok) throw new Error("ko");
    expect(r.value.deperditionsTotales).toBe(150);
  });

  it("ko si surface ou PAC absentes", () => {
    const r = calculer({ ...base, surfaceChauffee: 0, pacs: [] });
    expect(r.ok).toBe(false);
  });
});
