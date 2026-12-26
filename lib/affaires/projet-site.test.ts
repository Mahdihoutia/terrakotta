import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma } = vi.hoisted(() => ({
  prisma: {
    projet: { findFirst: vi.fn(), update: vi.fn(), create: vi.fn() },
    client: { findFirst: vi.fn() },
    site: { findFirst: vi.fn() },
  },
}));
vi.mock("@/lib/db", () => ({ prisma }));
vi.mock("@/lib/auth-helpers", () => ({
  ensureRole: vi.fn().mockResolvedValue(null),
  MUTATION_ROLES: [],
  READ_ROLES: [],
  DESTRUCTIVE_ROLES: [],
}));

import { POST } from "@/app/api/projets/route";
import { PATCH } from "@/app/api/projets/[id]/route";

const SITE = { id: "s1", adresse: "12 rue des Lilas", codePostal: "69003", ville: "Lyon" };
const req = (body: unknown) => new Request("http://x", { method: "POST", body: JSON.stringify(body) });
const patch = (body: unknown) => PATCH(req(body), { params: Promise.resolve({ id: "p1" }) });
const nouveau = { titre: "Chaufferie", clientId: "c1", typeClient: "PROFESSIONNEL", categorieCible: "TERTIAIRE" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  prisma.client.findFirst.mockResolvedValue({ id: "c1" });
  prisma.projet.findFirst.mockResolvedValue({ id: "p1", clientId: "c1" });
  // On ne teste que les données envoyées à la base : la réponse importe peu.
  prisma.projet.create.mockRejectedValue(new Error("stop"));
  prisma.projet.update.mockRejectedValue(new Error("stop"));
});

describe("site d'un projet", () => {
  it("création : rattache le site et en copie l'adresse", async () => {
    prisma.site.findFirst.mockResolvedValue(SITE);
    await POST(req({ ...nouveau, siteId: "s1" }));
    expect(prisma.site.findFirst.mock.calls[0][0].where).toEqual({ id: "s1", clientId: "c1", deletedAt: null });
    expect(prisma.projet.create.mock.calls[0][0].data).toMatchObject({
      siteId: "s1",
      adresseChantier: "12 rue des Lilas, 69003 Lyon",
    });
  });

  it("création : refuse le site d'un autre client", async () => {
    prisma.site.findFirst.mockResolvedValue(null);
    expect((await POST(req({ ...nouveau, siteId: "autre" }))).status).toBe(400);
    expect(prisma.projet.create).not.toHaveBeenCalled();
  });

  it("modification sans toucher au site : l'adresse reste intacte", async () => {
    await patch({ titre: "Nouveau titre", clientId: "c1" });
    const data = prisma.projet.update.mock.calls[0][0].data;
    expect(data).not.toHaveProperty("siteId");
    expect(data).not.toHaveProperty("adresseChantier");
  });

  it("changement de client sans nouveau site : l'ancien site est retiré", async () => {
    await patch({ clientId: "c2" });
    expect(prisma.projet.update.mock.calls[0][0].data).toMatchObject({ siteId: null, adresseChantier: null });
  });

  it("modification : refuse le site d'un autre client", async () => {
    prisma.site.findFirst.mockResolvedValue(null);
    expect((await patch({ siteId: "autre" })).status).toBe(400);
    expect(prisma.projet.update).not.toHaveBeenCalled();
  });
});
