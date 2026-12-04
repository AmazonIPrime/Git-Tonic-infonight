"use client";

import { useState } from "react";
import { Bouton } from "@/components/ui/bouton";
import { Champ } from "@/components/ui/champ";
import { cx } from "@/components/ui/classes";
import { Icone } from "@/components/ui/icones";
import { echantillonner } from "@/lib/domain/itineraire";
import { MAX_LONGUEUR_NOM, MAX_POINTS_TRAJET } from "@/lib/domain/trajet";
import { enregistrer } from "../trajet/actions";
import { formaterDistance, formaterDuree } from "../trajet/format";
import { MODES, type Affichage } from "./etapes";

const INSECABLE = " ";

function Boite({ libelle, valeur }: Readonly<{ libelle: string; valeur: string }>) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl border border-ligne bg-creux/50 px-3 py-2.5">
      <dt className="text-xs font-medium text-encre-3">{libelle}</dt>
      <dd className="text-xl font-semibold tracking-[-0.02em] text-encre tabular-nums">{valeur}</dd>
    </div>
  );
}

/** Enregistre l'itinéraire (au plus 200 points, comme un trajet tracé à la main) avec ses altitudes réelles. */
function Enregistrer({ affichage, nom }: Readonly<{ affichage: Affichage; nom: string }>) {
  const [fait, setFait] = useState(false);
  const points = echantillonner(affichage.points, MAX_POINTS_TRAJET).map((p) => ({ lat: p.lat, lon: p.lon }));
  if (fait) {
    return (
      <p role="status" className="flex items-center gap-2 px-1 font-medium text-statut-ok">
        <Icone nom="ok" />
        Trajet enregistré : il est dans l&apos;historique de l&apos;accueil.
      </p>
    );
  }
  return (
    <form
      action={async (donnees) => {
        await enregistrer(donnees);
        setFait(true);
      }}
      className="space-y-2"
    >
      <input type="hidden" name="points" value={JSON.stringify(points)} />
      <Champ libelle="Nom du trajet" name="nom" required maxLength={MAX_LONGUEUR_NOM} defaultValue={nom} />
      <Bouton variante="primaire" type="submit" pleineLargeur>
        Enregistrer le trajet
      </Bouton>
    </form>
  );
}

/** Résumé d'un itinéraire dans la feuille : mesures en boîtes, mode en clair, source citée, enregistrer, effacer. */
export function ResumeItineraire({ affichage, surEffacer }: Readonly<{ affichage: Affichage; surEffacer: () => void }>) {
  const r = affichage.resume;
  const horsPiste = affichage.mode === "vol-oiseau" || affichage.mode === "mixte";
  return (
    <section aria-label="Résumé de l'itinéraire" className="space-y-2.5">
      <h2 className="px-1 text-base font-semibold tracking-[-0.01em]">{affichage.titre}</h2>
      <p className={cx("flex items-center gap-2 px-1 font-medium", horsPiste ? "text-prudence-texte" : "text-encre-2")}>
        <Icone nom={horsPiste ? "prudence" : "trace"} />
        {MODES[affichage.mode]}
      </p>
      <dl aria-label="Mesures de l'itinéraire" className="grid grid-cols-2 gap-2">
        <Boite libelle="Distance" valeur={formaterDistance(r.distanceM).replace(" ", INSECABLE)} />
        <Boite libelle="Marche estimée" valeur={formaterDuree(r.dureeH)} />
        <Boite libelle="Montée" valeur={`+${Math.round(r.deniveleMonteeM)}${INSECABLE}m`} />
        <Boite libelle="Descente" valeur={`−${Math.round(r.deniveleDescenteM)}${INSECABLE}m`} />
      </dl>
      {r.altitudesIncompletes && <p className="px-1 text-sm text-encre-3">Altitudes en partie indisponibles : durée sans la pente sur ces tronçons.</p>}
      <p className="px-1 text-sm text-encre-3">{affichage.source}</p>
      {affichage.nomPropose !== null && <Enregistrer affichage={affichage} nom={affichage.nomPropose} />}
      <Bouton variante="discret" pleineLargeur onClick={surEffacer}>
        Effacer l&apos;itinéraire
      </Bouton>
    </section>
  );
}
