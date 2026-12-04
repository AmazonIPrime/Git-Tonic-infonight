"use client";

import { useState, useSyncExternalStore } from "react";
import type { EtatConsolide, PointTrace, PositionQg } from "@/lib/domain/qg-contrat";
import type { PointGps } from "@/lib/domain/trajet";
import { Carte, type TraceCarte } from "@/components/carte/carte";
import { ApercuTrajet } from "@/components/accueil/apercu-trajet";
import { Boite } from "@/components/ui/boite";
import { Horodatage } from "../horodatage";

function sansAbonnement() {
  return () => {};
}

/** WebGL disponible dans ce navigateur (MapLibre en a besoin) ; lu une fois, jamais côté serveur. */
export function webglDisponible(): boolean {
  try {
    const toile = document.createElement("canvas");
    return Boolean(toile.getContext("webgl2") ?? toile.getContext("webgl"));
  } catch {
    return false;
  }
}

let webglMemorise: boolean | undefined;
function lireWebgl(): boolean {
  webglMemorise ??= webglDisponible();
  return webglMemorise;
}

/** Pour les tests : oublie la détection mémorisée. */
export function oublierWebgl() {
  webglMemorise = undefined;
}

type ProprietesCarteQg = Pick<EtatConsolide, "position" | "trace" | "trajet">;

type Vue = { cle: string; traces: TraceCarte[]; cadre: PointGps[]; itineraire: PointGps[] };

function versGps(p: PointTrace | PositionQg): PointGps {
  return { lat: p.lat, lon: p.lon };
}

/**
 * Tracés et cadrage, recalculés seulement quand une nouvelle position arrive (dernier point, longueur, trajet) : un
 * rafraîchissement qui ne change rien ne refait pas les couches ni ne recadre la carte.
 */
function cleVue({ position, trace, trajet }: ProprietesCarteQg): string {
  return [position?.mesureeLe ?? "", trace.length, trace.at(-1)?.mesureeLe ?? "", trajet?.id ?? ""].join("|");
}

function construireVue(e: ProprietesCarteQg): Vue {
  const trace = e.trace.map(versGps);
  const cadre = e.position ? [...trace, versGps(e.position)] : trace;
  return {
    cle: cleVue(e),
    traces: trace.length > 1 ? [{ id: "trace", points: trace }] : [],
    cadre: cadre.length > 0 ? cadre : (e.trajet?.points ?? []),
    itineraire: e.trajet?.points ?? [],
  };
}

function Legende({ position, trace, trajet }: Readonly<ProprietesCarteQg>) {
  return (
    <div className="flex flex-col gap-1 text-sm text-encre-2">
      {position ? (
        <p className="text-base font-medium text-encre">
          Position du <Horodatage date={position.mesureeLe} />
          {position.precisionM === null ? "" : `, ± ${Math.round(position.precisionM)} m`}
        </p>
      ) : (
        <p className="text-base font-medium text-encre">Aucune position reçue du téléphone.</p>
      )}
      {trace.length > 1 && <p>Tirets gris : positions reçues ces 6 dernières heures.</p>}
      {trajet && (
        <p>
          Bleu : dernier trajet planifié, « {trajet.nom} » (préparé le <Horodatage date={trajet.creeLe} />
          ), pas forcément en cours.
        </p>
      )}
    </div>
  );
}

/**
 * Carte du QG : dernière position réelle et sa précision, trace des 6 dernières heures, dernier trajet planifié.
 * Sans WebGL, un aperçu statique du tracé (tuiles et SVG) ; sans aucune position ni trajet, on le dit, sans carte vide.
 */
export function CarteQg(proprietes: Readonly<ProprietesCarteQg>) {
  const webgl = useSyncExternalStore(sansAbonnement, lireWebgl, () => true);
  const [vue, setVue] = useState(() => construireVue(proprietes));
  if (vue.cle !== cleVue(proprietes)) setVue(construireVue(proprietes));

  const { position } = proprietes;
  const rien = position === null && vue.cadre.length === 0;
  return (
    <Boite as="section" rembourrage="aucun" aria-labelledby="titre-carte-qg" className="flex flex-col overflow-hidden">
      <h2 id="titre-carte-qg" className="sr-only">
        Position de l&apos;explorateur
      </h2>
      {!rien && (
        <div className="relative h-72 overflow-hidden md:h-80">
          {webgl ? (
            <Carte
              position={position ? versGps(position) : null}
              precisionM={position?.precisionM ?? null}
              traces={vue.traces}
              itineraire={vue.itineraire}
              cadrer={vue.cadre}
              controles="mobiles"
              classeConteneur="h-72 md:h-80 w-full"
            />
          ) : (
            <ApercuTrajet points={vue.cadre} />
          )}
        </div>
      )}
      <div className="p-4">
        <Legende {...proprietes} />
      </div>
    </Boite>
  );
}
