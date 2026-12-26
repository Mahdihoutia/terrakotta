import { prisma } from "@/lib/db";

/** Site actif appartenant bien à ce client, ou null. */
export function chargerSiteDuClient(siteId: string, clientId: string) {
  return prisma.site.findFirst({
    where: { id: siteId, clientId, deletedAt: null },
    select: { id: true, adresse: true, codePostal: true, ville: true },
  });
}
