"use client";

import { useState } from "react";
import type { EntreeJournal } from "@/lib/domain/qg-contrat";
import { messageEnTexte } from "@/lib/domain/qg";
import { Boite } from "@/components/ui/boite";
import { Bouton } from "@/components/ui/bouton";
import { GroupeBascule, type OptionBascule } from "@/components/ui/groupe-bascule";
import { Icone } from "@/components/ui/icones";
import { Horodatage, MessageQg } from "../horodatage";
import { filtrerJournal, journalVide, type FiltreJournal } from "./textes";

const OPTIONS: readonly OptionBascule<FiltreJournal>[] = [
  { valeur: "tout", nom: "Tout" },
  { valeur: "alertes", nom: "Alertes" },
  { valeur: "signes", nom: "Signes de vie" },
  { valeur: "vigilance", nom: "Vigilance" },
];

export type ProprietesJournal = {
  journal: readonly EntreeJournal[];
  operateur: string;
  /** Id de l'événement dont la clôture part au serveur. */
  enCours: number | null;
  surClore: (idEvenement: number) => void;
};

function Marque({ gravite }: Readonly<{ gravite: EntreeJournal["gravite"] }>) {
  if (gravite === "alerte") {
    return (
      <span className="inline-flex items-center gap-1 text-sm font-semibold text-danger">
        <Icone nom="danger" taille={16} />
        Alerte
      </span>
    );
  }
  if (gravite === "surveiller") {
    return (
      <span className="inline-flex items-center gap-1 text-sm font-semibold text-prudence-texte">
        <Icone nom="prudence" taille={16} />À surveiller
      </span>
    );
  }
  return null;
}

function Ligne({ entree, operateur, enCours, surClore }: Readonly<{ entree: EntreeJournal } & Omit<ProprietesJournal, "journal">>) {
  return (
    <li className="grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-1 py-3">
      <span className="pt-0.5 text-sm font-medium text-encre-2 tabular-nums">
        <Horodatage date={entree.date} jour={false} />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex flex-wrap items-center gap-x-2 font-medium">
          <MessageQg message={entree.titre} />
          <Marque gravite={entree.gravite} />
        </p>
        {entree.detail && <p className="text-sm text-encre-2">{entree.detail}</p>}
        {entree.position && (
          <p className="text-sm text-encre-2 tabular-nums">
            Position {entree.position.lat.toFixed(5)}, {entree.position.lon.toFixed(5)}
          </p>
        )}
        {entree.acquittement && (
          <p className="text-sm text-encre-2">
            Pris en charge par {entree.acquittement.par} à <Horodatage date={entree.acquittement.le} jour={false} />
          </p>
        )}
        {entree.clos && (
          <p className="text-sm text-encre-2">
            Clos par {entree.clos.par} le <Horodatage date={entree.clos.le} />
          </p>
        )}
        {entree.idEvenement !== null && (
          <Bouton
            variante="secondaire"
            className="mt-1 self-start"
            disabled={operateur === "" || enCours !== null}
            onClick={() => surClore(entree.idEvenement as number)}
            aria-label={`Clore : ${messageEnTexte(entree.titre)}`}
          >
            {enCours === entree.idEvenement ? "Envoi…" : "Clore"}
          </Bouton>
        )}
      </div>
    </li>
  );
}

/** Journal chronologique du QG (plus récent en haut), filtrable ; un SOS ou une chute encore ouverts se closent ici. */
export function Journal({ journal, ...reste }: Readonly<ProprietesJournal>) {
  const [filtre, setFiltre] = useState<FiltreJournal>("tout");
  const entrees = filtrerJournal(journal, filtre);
  return (
    <Boite as="section" aria-labelledby="titre-journal" className="flex flex-col gap-3">
      <h2 id="titre-journal" className="text-lg font-semibold">
        Journal
      </h2>
      <GroupeBascule libelle="Filtrer le journal" options={OPTIONS} valeur={filtre} surChoix={setFiltre} />
      {entrees.length === 0 ? (
        <p className="py-4 text-encre-2">{journalVide(filtre)}</p>
      ) : (
        <ol aria-label="Entrées du journal" className="flex flex-col divide-y divide-ligne">
          {entrees.map((e) => (
            <Ligne key={e.id} entree={e} {...reste} />
          ))}
        </ol>
      )}
    </Boite>
  );
}
