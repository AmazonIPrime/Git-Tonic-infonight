"use client";

import { useState } from "react";
import { Carte, type TraceCarte } from "@/components/carte/carte";
import { usePosition } from "@/components/carte/position";
import type { Lieu } from "@/lib/data/trajet";
import { resumerTrajet, type PointGps } from "@/lib/domain/trajet";
import { ajouterUnLieu, enregistrer } from "./actions";
import { formaterDistance, formaterDuree } from "./format";

const CHAMP = "block w-full rounded border p-3 bg-background";
const BOUTON = "rounded border-2 px-4 py-3 font-bold";
/** Carte bord à bord sur mobile (le layout ajoute px-6) et haute comme l'écran sous la barre du thème ; encadrée sur grand écran. */
const CONTENEUR_CARTE = "relative -mx-6 h-[calc(100dvh-var(--hauteur-barre,3.5rem))] min-h-[28rem] overflow-hidden md:mx-0 md:h-[78vh] md:rounded-xl md:border";

type Mode = "trajet" | "lieu";

export function Planificateur({ lieux, traces }: Readonly<{ lieux: readonly Lieu[]; traces: readonly TraceCarte[] }>) {
  const gps = usePosition();
  const [mode, setMode] = useState<Mode>("trajet");
  const [points, setPoints] = useState<PointGps[]>([]);
  const [lieuEnAttente, setLieuEnAttente] = useState<PointGps | null>(null);

  const surClic = (p: PointGps) => (mode === "trajet" ? setPoints((liste) => [...liste, p]) : setLieuEnAttente(p));
  // Estimation sur le plat pendant le tracé ; les altitudes réelles sont ajoutées à l'enregistrement.
  const apercu = resumerTrajet(points.map((p) => ({ ...p, altitude: null })), new Date());

  const outils = (
    <section aria-label="Planifier" className="space-y-4">
      <h2 className="text-lg font-bold">Planifier</h2>
      <div className="flex flex-wrap gap-2">
        {gps.position && (
          <button type="button" className={BOUTON} onClick={() => setPoints((l) => [...l, gps.position as PointGps])}>
            Partir de ma position
          </button>
        )}
        <button type="button" className={BOUTON} aria-pressed={mode === "trajet"} onClick={() => setMode("trajet")}>
          Tracer un trajet
        </button>
        <button type="button" className={BOUTON} aria-pressed={mode === "lieu"} onClick={() => setMode("lieu")}>
          Poser un lieu
        </button>
      </div>

      {gps.erreur && <p role="alert">{gps.erreur}</p>}
      {gps.position && gps.mesureeLe && (
        <p>
          Position mesurée à {gps.mesureeLe.toLocaleTimeString("fr-FR")}, précision {Math.round(gps.precisionM ?? 0)} m.
        </p>
      )}
      <p>{mode === "trajet" ? "Touche la carte pour ajouter un point de passage." : "Touche la carte à l'endroit du lieu."}</p>

      {mode === "lieu" && lieuEnAttente && (
        <form action={ajouterUnLieu} onSubmit={() => setLieuEnAttente(null)} className="space-y-2 rounded border p-4">
          <p>
            Lieu en {lieuEnAttente.lat.toFixed(5)}, {lieuEnAttente.lon.toFixed(5)}
          </p>
          <input type="hidden" name="lat" value={lieuEnAttente.lat} />
          <input type="hidden" name="lon" value={lieuEnAttente.lon} />
          <label className="block">
            Nom <input name="nom" required maxLength={80} className={CHAMP} />
          </label>
          <label className="block">
            Type{" "}
            <select name="type" className={CHAMP} defaultValue="camp">
              <option value="camp">Camp</option>
              <option value="helisurface">Hélisurface</option>
              <option value="repere">Repère</option>
            </select>
          </label>
          <button className={BOUTON}>Enregistrer le lieu</button>
        </form>
      )}

      {mode === "trajet" && (
        <section aria-label="Trajet en cours" className="space-y-2 rounded border p-4">
          <p>
            {points.length} point{points.length > 1 ? "s" : ""} · {formaterDistance(apercu.distanceM)} · environ {formaterDuree(apercu.dureeH)} de
            marche sur le plat
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={BOUTON} disabled={points.length === 0} onClick={() => setPoints((l) => l.slice(0, -1))}>
              Retirer le dernier point
            </button>
            <button type="button" className={BOUTON} disabled={points.length === 0} onClick={() => setPoints([])}>
              Tout effacer
            </button>
          </div>
          {points.length >= 2 && (
            <form action={enregistrer} onSubmit={() => setPoints([])} className="space-y-2">
              <input type="hidden" name="points" value={JSON.stringify(points)} />
              <label className="block">
                Nom du trajet <input name="nom" required maxLength={80} className={CHAMP} />
              </label>
              <button className={BOUTON}>Enregistrer le trajet</button>
            </form>
          )}
        </section>
      )}
    </section>
  );

  return (
    <div className="mt-4">
      <Carte
        meteo
        position={gps.position}
        points={points}
        lieux={lieux}
        traces={traces}
        surClic={surClic}
        centrerSur={gps.position}
        surLocaliser={gps.localiser}
        localisationEnCours={gps.enCours}
        classeConteneur={CONTENEUR_CARTE}
        titrePanneau="Trajet et météo"
        panneau={outils}
      />
    </div>
  );
}
