import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

/** GET /api/health — Sonde publique : ne renvoie aucune donnée ni configuration. */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok" });
  } catch (error) {
    console.error("[API /api/health]", error);
    return NextResponse.json({ status: "error" }, { status: 500 });
  }
}
