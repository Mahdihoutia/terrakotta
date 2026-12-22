import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getToken } = vi.hoisted(() => ({ getToken: vi.fn() }));
vi.mock("next-auth/jwt", () => ({ getToken }));

import { config, middleware } from "../middleware";

const appeler = (chemin: string, method = "GET") =>
  middleware(new NextRequest(`http://localhost:3000${chemin}`, { method }));

describe("middleware", () => {
  beforeEach(() => getToken.mockReset().mockResolvedValue(null));

  it("s'applique au dashboard et à toute l'API", () => {
    expect(config.matcher).toEqual(["/dashboard/:path*", "/api/:path*"]);
  });

  it("refuse l'API sans session, y compris une route inconnue ou un préfixe trompeur", async () => {
    for (const p of ["/api/projets", "/api/debug/db", "/api/future-route", "/api/contacts", "/api/authentique", "/api/users/invite"]) {
      expect((await appeler(p)).status, p).toBe(401);
    }
    expect((await appeler("/api/agents", "POST")).status).toBe(401);
  });

  it("laisse passer les routes publiques sans session", async () => {
    for (const p of ["/api/auth/session", "/api/auth/reset-password", "/api/contact", "/api/health", "/api/users/invite/accept"]) {
      expect((await appeler(p)).headers.get("x-middleware-next"), p).toBe("1");
    }
  });

  it("redirige les pages du dashboard vers la connexion", async () => {
    const res = await appeler("/dashboard/projets");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/auth/login");
  });

  it("laisse passer un utilisateur connecté", async () => {
    getToken.mockResolvedValue({ sub: "u1" });
    expect((await appeler("/api/projets")).headers.get("x-middleware-next")).toBe("1");
  });
});

describe("routes API", () => {
  const PUBLIQUES = ["auth/", "contact/", "health/", "users/invite/accept/"];
  const racine = join(process.cwd(), "app/api");
  const routes = readdirSync(racine, { recursive: true, encoding: "utf8" }).filter(
    (f) => f.endsWith("route.ts") && !PUBLIQUES.some((p) => f.startsWith(p)),
  );

  it("contrôlent toutes la session dans chaque méthode", () => {
    expect(routes.length).toBeGreaterThan(50);
    const ouvertes = routes.flatMap((f) =>
      readFileSync(join(racine, f), "utf8")
        .split(/^(?=export )/m)
        .filter((bloc) => /^export (async function|const) (GET|POST|PUT|PATCH|DELETE)\b/.test(bloc))
        .filter((bloc) => !/ensureRole\(|requireRole\(|getSession\(/.test(bloc))
        .map((bloc) => `${f} ${bloc.slice(0, 40)}`),
    );
    expect(ouvertes).toEqual([]);
  });
});
