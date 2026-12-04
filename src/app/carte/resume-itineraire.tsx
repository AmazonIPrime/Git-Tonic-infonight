"use client";

import { useState } from "react";
import { Bouton } from "@/components/ui/bouton";
import { Champ } from "@/components/ui/champ";
import { cx } from "@/components/ui/classes";
import { Icone } from "@/components/ui/icones";
import { serialiserEtapes } from "@/lib/domain/etapes";
import { echantillonner } from "@/lib/domain/itineraire";
import { MAX_LONGUEUR_NOM, MAX_POINTS_TRAJET } from "@/lib/domain/trajet";
import { enregistrer } from "../trajet/actions";
import { formaterDistance, formaterDuree } from "../trajet/format";
import { MODES, type Affichage, type TronconResume } from "./etapes";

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
      {/* Format brut de serialiserEtapes (le formulaire l'encode lui-même) : les étapes reviennent avec le trajet. */}
      <input type="hidden" name="etapes" value={serialiserEtapes(affichage.etapes)} />
      <Champ libelle="Nom du trajet" name="nom" required maxLength={MAX_LONGUEUR_NOM} defaultValue={nom} />
      <Bouton variante="secondaire" type="submit" pleineLargeur>
        Enregistrer le trajet
      </Bouton>
    </form>
  );
}

/** Repère d'un bout de tronçon : A (départ), numéro d'étape, B (arrivée), comme les pastilles de la carte. */
function repere(i: number, total: number): string {
  if (i === 0) return "A";
  return i === total ? "B" : String(i);
}

/** Une ligne par tronçon : « A → 1 · 4,2 km · 1 h 05 », hors piste signalé. */
function Troncons({ troncons }: Readonly<{ troncons: readonly TronconResume[] }>) {
  return (
    <ol aria-label="Tronçons" className="space-y-1 rounded-xl border border-ligne px-3 py-2">
      {troncons.map((t, i) => (
        <li key={`${repere(i, troncons.length)}-${repere(i + 1, troncons.length)}`} className="flex flex-wrap items-baseline justify-between gap-x-3 text-base tabular-nums">
          <span className="font-semibold">
            {repere(i, troncons.length)} → {repere(i + 1, troncons.length)}
          </span>
          <span className={t.mode === "pied" ? "text-encre-2" : "text-prudence-texte"}>
            {formaterDistance(t.distanceM).replace(" ", INSECABLE)} · {formaterDuree(t.dureeH)}
            {t.mode === "pied" ? "" : " · hors piste"}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Résumé d'un itinéraire dans la feuille : mesures en boîtes, détail par tronçon, mode en clair, source citée, puis
 * « Démarrer la navigation », enregistrer, effacer.
 */
export function ResumeItineraire({ affichage, surEffacer, surDemarrer }: Readonly<{ affichage: Affichage; surEffacer: () => void; surDemarrer: () => void }>) {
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
      {affichage.troncons.length > 1 && <Troncons troncons={affichage.troncons} />}
      <p className="px-1 text-sm text-encre-3">{affichage.source}</p>
      <Bouton variante="primaire" taille="lg" pleineLargeur icone="fleche" onClick={surDemarrer}>
        Démarrer la navigation
      </Bouton>
      {affichage.nomPropose !== null && <Enregistrer affichage={affichage} nom={affichage.nomPropose} />}
      <Bouton variante="discret" pleineLargeur onClick={surEffacer}>
        Effacer l&apos;itinéraire
      </Bouton>
    </section>
  );
}
