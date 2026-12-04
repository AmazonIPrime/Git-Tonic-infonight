"use client";

import { useSyncExternalStore } from "react";
import { decouperMessage, formaterHorodatage } from "@/lib/domain/qg";

function sansAbonnement() {
  return () => {};
}

/**
 * Date enregistrée (ISO, UTC) affichée à l'heure du téléphone qui regarde le QG.
 * Le serveur ne connaît pas ce fuseau : il rend un texte stable en UTC, que React garde à l'hydratation
 * (instantané serveur de useSyncExternalStore), puis remplace par l'heure locale dès le montage. `jour` faux : l'heure seule.
 */
export function Horodatage({ date, jour = true }: Readonly<{ date: string; jour?: boolean }>) {
  const dansLeNavigateur = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );
  const texte = dansLeNavigateur ? formaterHorodatage(date, { jour }) : `${formaterHorodatage(date, { fuseau: "UTC", jour })} UTC`;
  return <time dateTime={date}>{texte}</time>;
}

/** Message du QG dont les heures marquées (`[[ISO]]`) passent à l'heure du navigateur : même heure partout, comme le journal. */
export function MessageQg({ message }: Readonly<{ message: string }>) {
  return (
    <>
      {decouperMessage(message).map((m, i) =>
        m.date ? <Horodatage key={`${i}-${m.texte}`} date={m.texte} jour={false} /> : <span key={`${i}-${m.texte}`}>{m.texte}</span>,
      )}
    </>
  );
}
