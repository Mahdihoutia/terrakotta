import { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

import type { NextRequest } from "next/server";

/**
 * Routes API accessibles sans session. Toute autre route /api/* est refusée :
 * une nouvelle route est donc protégée par défaut.
 */
const API_PUBLIQUES = ["/api/auth", "/api/contact", "/api/health", "/api/users/invite/accept"];

function estApiPublique(pathname: string): boolean {
  return API_PUBLIQUES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Middleware de protection des routes /dashboard/* et /api/*.
 *
 * Sans session : redirection vers /auth/login pour les pages, 401 JSON pour l'API.
 * Les rôles sont contrôlés dans chaque route (cf. lib/auth-helpers.ts).
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const estApi = pathname === "/api" || pathname.startsWith("/api/");
  if (estApi && estApiPublique(pathname)) return NextResponse.next();

  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  if (!token) {
    if (estApi) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
    }
    const loginUrl = new URL("/auth/login", request.url);
    loginUrl.searchParams.set("callbackUrl", request.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/api/:path*"],
};
