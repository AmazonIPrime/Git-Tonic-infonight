"use client";

import { useState, useTransition } from "react";
import type { EtatConsolide } from "@/lib/domain/qg-contrat";
import { Boite } from "@/components/ui/boite";
import { Bouton } from "@/components/ui/bouton";
import { Champ } from "@/components/ui/champ";
import { Icone } from "@/components/ui/icones";
import { AlerteSonore } from "../alerte-sonore";
import { Horodatage } from "../horodatage";
import { useEtatQg, useSecondeCourante } from "./actualisation";
import { CarteQg } from "./carte-qg";
import { Journal } from "./journal";
import { Mesures } from "./mesures";
import { ecrireOperateur, useOperateur } from "./operateur";
import { Statut } from "./statut";
import { ilYASecondes } from "./textes";

/** Server Actions du QG, passées par le composant serveur (les mêmes fonctions que les routes du téléphone). */
export type ActionsQg = {
  acquitter: (cle: unknown, par: unknown) => Promise<boolean>;
  clore: (id: unknown, par: unknown) => Promise<boolean>;
};

function Fraicheur({ horsLigne, recuLeMs, genereLe }: Readonly<{ horsLigne: boolean; recuLeMs: number; genereLe: string }>) {
  const seconde = useSecondeCourante();
  if (horsLigne) {
    return (
      <p className="flex items-center gap-1.5 text-sm font-medium text-prudence-texte">
        <Icone nom="prudence" taille={16} />
        QG hors ligne : dernière donnée de <Horodatage date={genereLe} jour={false} />
      </p>
    );
  }
  if (seconde === null) return <p className="text-sm text-encre-2">Mise à jour automatique toutes les 15 s</p>;
  return <p className="text-sm text-encre-2">Mis à jour {ilYASecondes(seconde - Math.floor(recuLeMs / 1000))}</p>;
}

/** Nom de l'opérateur : demandé une fois sur cet écran, il signe les prises en charge (ce n'est pas une connexion). */
function Operateur({ operateur }: Readonly<{ operateur: string }>) {
  const [modification, setModification] = useState(false);
  if (operateur !== "" && !modification) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-encre-2">
          Opérateur : <span className="font-semibold text-encre">{operateur}</span>
        </p>
        <Bouton variante="discret" onClick={() => setModification(true)}>
          Changer
        </Bouton>
      </div>
    );
  }
  function enregistrer(donnees: FormData) {
    const nom = donnees.get("operateur");
    ecrireOperateur(typeof nom === "string" ? nom : "");
    setModification(false);
  }
  return (
    <form action={enregistrer} className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <div className="sm:min-w-64">
        <Champ
          libelle="Ton nom d'opérateur"
          name="operateur"
          defaultValue={operateur}
          required
          maxLength={40}
          autoComplete="name"
          aide="Il signe les prises en charge, sur cet écran seulement."
        />
      </div>
      <Bouton type="submit" variante="secondaire" className="sm:mb-6">
        Enregistrer
      </Bouton>
    </form>
  );
}

/**
 * Tableau de bord du QG « Star Command » : statut et raison en premier (lisibles d'un coup d'œil sur téléphone),
 * puis opérateur et son, carte, mesures, journal. Tenu à jour par
 * GET /api/qg/etat ; le son suit les alertes non prises en charge. Mobile d'abord, deux colonnes à partir de md.
 */
export function TableauDeBord({ etatInitial, acquitter, clore }: Readonly<{ etatInitial: EtatConsolide } & ActionsQg>) {
  const { etat, horsLigne, recuLeMs, relire } = useEtatQg(etatInitial);
  const operateur = useOperateur();
  const [cleEnCours, setCleEnCours] = useState<string | null>(null);
  const [idEnCours, setIdEnCours] = useState<number | null>(null);
  const [retour, setRetour] = useState("");
  const [, demarrer] = useTransition();

  const clesAlerte = etat.constats.filter((c) => c.gravite === "alerte" && c.acquittement === null).map((c) => c.cle);

  function envoyer(action: () => Promise<boolean>, refus: string, fin: () => void) {
    setRetour("");
    demarrer(async () => {
      try {
        if (!(await action())) setRetour(refus);
      } catch {
        setRetour("Envoi impossible : le serveur ne répond pas. Réessaie.");
      } finally {
        fin();
        await relire();
      }
    });
  }

  function prendreEnCharge(cle: string) {
    setCleEnCours(cle);
    envoyer(() => acquitter(cle, operateur), "Prise en charge refusée : vérifie ton nom d'opérateur.", () => setCleEnCours(null));
  }

  function cloreEvenement(id: number) {
    setIdEnCours(id);
    envoyer(() => clore(id, operateur), "Clôture refusée : l'événement est peut-être déjà clos.", () => setIdEnCours(null));
  }

  return (
    <div className="flex flex-col gap-4 pb-[calc(env(safe-area-inset-bottom)+4.5rem)]">
      <Statut etat={etat} operateur={operateur} enCours={cleEnCours} surPrendreEnCharge={prendreEnCharge} />
      {operateur === "" && clesAlerte.length > 0 && (
        <p className="text-sm font-medium text-encre-2">Indique ton nom d&apos;opérateur pour prendre une alerte en charge.</p>
      )}
      <p aria-live="polite" className="text-sm font-medium text-danger empty:hidden">
        {retour}
      </p>
      <Boite ton="creux" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Fraicheur horsLigne={horsLigne} recuLeMs={recuLeMs} genereLe={etat.genereLe} />
          <Bouton variante="discret" onClick={() => void relire()}>
            Actualiser
          </Bouton>
        </div>
        <Operateur operateur={operateur} />
        <AlerteSonore alerteNonAcquittee={etat.alerteNonAcquittee} cles={clesAlerte} />
      </Boite>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <CarteQg position={etat.position} trace={etat.trace} trajet={etat.trajet} />
        <Mesures etat={etat} />
      </div>
      <Journal journal={etat.journal} operateur={operateur} enCours={idEnCours} surClore={cloreEvenement} />
    </div>
  );
}
