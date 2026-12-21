"use client";

import { useCallback, useEffect, useState } from "react";
import type { ActiviteDTO, InterlocuteurDTO } from "@/lib/affaires/types";
import InterlocuteursCard from "./InterlocuteursCard";
import JournalActivite from "./JournalActivite";

interface Props {
  clientId: string;
}

/** Bloc « interlocuteurs + journal » de la fiche contact. */
export default function ContactPilotage({ clientId }: Props) {
  const [interlocuteurs, setInterlocuteurs] = useState<InterlocuteurDTO[]>([]);
  const [activites, setActivites] = useState<ActiviteDTO[] | null>(null);

  useEffect(() => {
    let annule = false;
    fetch(`/api/activites?clientId=${clientId}&limit=100`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<ActiviteDTO[]>) : []))
      .then((data) => {
        if (!annule) setActivites(data);
      })
      .catch(() => {
        if (!annule) setActivites([]);
      });
    return () => {
      annule = true;
    };
  }, [clientId]);

  const surInterlocuteurs = useCallback((list: InterlocuteurDTO[]) => setInterlocuteurs(list), []);

  return (
    <>
      <InterlocuteursCard clientId={clientId} onLoaded={surInterlocuteurs} />
      {activites === null ? (
        <div className="h-48 animate-pulse rounded-2xl bg-muted" aria-busy="true" aria-label="Chargement du journal" />
      ) : (
        <JournalActivite
          titre="Journal des échanges"
          activites={activites}
          onChange={setActivites}
          cible={{ clientId }}
          interlocuteurs={interlocuteurs}
          afficherAffaire
        />
      )}
    </>
  );
}
