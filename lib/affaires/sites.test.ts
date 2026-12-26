import { describe, expect, it } from "vitest";
import { siteSchema } from "./schemas";
import { formaterAdresse, libelleSite } from "./sites";

describe("adresse d'un site", () => {
  it("assemble adresse, code postal et ville sans séparateur orphelin", () => {
    expect(formaterAdresse({ adresse: " 12 rue des Lilas ", codePostal: "69003", ville: "Lyon" })).toBe("12 rue des Lilas, 69003 Lyon");
    expect(formaterAdresse({ adresse: "12 rue des Lilas", codePostal: null, ville: "" })).toBe("12 rue des Lilas");
  });

  it("préfixe le nom du site quand il existe", () => {
    const s = { adresse: "1 quai Nord", codePostal: "44000", ville: "Nantes" };
    expect(libelleSite({ ...s, nom: "Entrepôt" })).toBe("Entrepôt — 1 quai Nord, 44000 Nantes");
    expect(libelleSite({ ...s, nom: "  " })).toBe("1 quai Nord, 44000 Nantes");
  });
});

describe("siteSchema", () => {
  it("exige une adresse et un code postal à 5 chiffres s'il est saisi", () => {
    expect(siteSchema.safeParse({ adresse: "  " }).success).toBe(false);
    expect(siteSchema.safeParse({ adresse: "1 rue A", codePostal: "690" }).success).toBe(false);
    expect(siteSchema.safeParse({ adresse: "1 rue A", codePostal: "" }).success).toBe(true);
  });
});
