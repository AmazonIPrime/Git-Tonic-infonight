"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useAudioDebloque } from "@/app/qg/audio";
import { useVerrouEcran } from "@/app/qg/verrou-ecran";
import { useBattement, useVidageFile } from "./battement";
import { majCapteurs } from "./capteurs";
import { FenetreChute, useChute } from "./chute";
import { contactsASynchroniser, synchroniserContacts } from "./contacts-urgence";
import { useContactsUrgencePourAlerte } from "./gestion-contacts-urgence";
import { Pastille } from "./pastille";
import { FenetreRelance, useRelance } from "./relance";
import { inscrireDeblocageSon, useRelanceActive, useTeleassistanceActive } from "./reglages-memorises";

/**
 * Télé-assistance de l'explorateur, montée dans le layout : elle suit toutes les pages. Tant qu'elle est active sur ce
 * téléphone : battement vers le QG (position, batterie, mouvement), file d'envoi hors ligne, détection de chute,
 * relance « Tout va bien ? », écran gardé allumé. Elle ne rend que la pastille d'état et, au besoin, un écran
 * d'urgence (chute d'abord, sinon relance) ; les réglages sont sur /qg/telephone.
 */
export function Teleassistance() {
  const chemin = usePathname();
  const active = useTeleassistanceActive();
  const relanceActive = useRelanceActive();
  const { contexte, debloquer } = useAudioDebloque(active);
  const verrou = useVerrouEcran(active);
  const contactsSms = useContactsUrgencePourAlerte();

  // La page « Ce téléphone » débloque le son de ce composant pendant son geste d'activation.
  useEffect(() => {
    inscrireDeblocageSon(debloquer);
    return () => inscrireDeblocageSon(null);
  });

  useEffect(() => {
    majCapteurs({ ecran: verrou });
  }, [verrou]);

  // Le QG connaît les contacts d'urgence : renvoyés au démarrage (idempotent), puis à chaque tour s'ils ont échoué.
  useEffect(() => {
    if (active) void synchroniserContacts();
  }, [active]);

  useBattement(active);
  useVidageFile(() => {
    if (active && contactsASynchroniser()) void synchroniserContacts();
  });
  const { relance, repondre: repondreRelance, demanderAide: aideRelance } = useRelance(active && relanceActive, contexte);
  const { chute, maintenant, repondre: repondreChute, demanderAide: aideChute } = useChute(active, contexte);

  return (
    <>
      <Pastille chemin={chemin} active={active} />
      {chute && <FenetreChute chute={chute} maintenantMs={maintenant} repondre={repondreChute} demanderAide={aideChute} contacts={contactsSms} />}
      {!chute && relance && <FenetreRelance relance={relance} repondre={repondreRelance} demanderAide={aideRelance} contacts={contactsSms} />}
    </>
  );
}
