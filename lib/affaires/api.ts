import { NextResponse } from "next/server";
import type { z } from "zod";

export type ParseResult<T> = { ok: true; data: T } | { ok: false; response: NextResponse };

/** Lit le corps JSON et le valide ; renvoie une réponse 400/422 prête à l'emploi sinon. */
export async function parseBody<S extends z.ZodTypeAny>(
  request: Request,
  schema: S,
): Promise<ParseResult<z.infer<S>>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false, response: NextResponse.json({ error: "JSON invalide" }, { status: 400 }) };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "ValidationError", issues: parsed.error.issues },
        { status: 422 },
      ),
    };
  }
  return { ok: true, data: parsed.data };
}

export function introuvable(quoi: string): NextResponse {
  return NextResponse.json({ error: `${quoi} introuvable` }, { status: 404 });
}

export function erreurServeur(contexte: string, err: unknown, message: string): NextResponse {
  console.error(`[${contexte}]`, err);
  return NextResponse.json({ error: message }, { status: 500 });
}
