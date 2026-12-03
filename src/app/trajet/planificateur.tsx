"use client";

import { useState } from "react";
import { Carte, type TraceCarte } from "@/components/carte/carte";
import { usePosition } from "@/components/carte/position";
import { Alerte } from "@/components/ui/alerte";
import { Bouton } from "@/components/ui/bouton";
import { Champ, ChampChoix } from "@/components/ui/champ";
import { GroupeBascule } from "@/components/ui/groupe-bascule";
import type { Lieu } from "@/lib/data/trajet";
import { resumerTrajet, type PointGps } from "@/lib/domain/trajet";
import { ajouterUnLieu, enregistrer } from "./actions";
import { formaterDistance, formaterDuree } from "./format";

/** Carte bord à bord sur mobile (le layout ajoute px-6) et haute comme l'écran sous la barre du thème ; encadrée sur grand écran. */
const CONTENEUR_CARTE =
  "relative -mx-6 h-[calc(100dvh-var(--hauteur-barre,3.5rem))] min-h-[28rem] overflow-hidden md:mx-0 md:h-[78vh] md:rounded-2xl md:border md:border-ligne md:shadow-sm";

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
      <h2 className="text-lg font-semibold">Planifier</h2>
      <div className="flex flex-wrap items-center gap-2">
        {gps.position && (
          <Bouton icone="localiser" onClick={() => setPoints((l) => [...l, gps.position as PointGps])}>
            Partir de ma position
          </Bouton>
        )}
        <GroupeBascule
          libelle="Mode"
          valeur={mode}
          surChoix={setMode}
          options={[
            { valeur: "trajet", nom: "Tracer un trajet", icone: "trace" },
            { valeur: "lieu", nom: "Poser un lieu", icone: "repere" },
          ]}
        />
      </div>

      {/* Erreur technique (GPS refusé ou indisponible) : niveau prudence. */}
      {gps.erreur && <Alerte niveau="prudence">{gps.erreur}</Alerte>}
      {gps.position && gps.mesureeLe && (
        <p className="text-sm text-encre-2">
          Position mesurée à {gps.mesureeLe.toLocaleTimeString("fr-FR")}, précision {Math.round(gps.precisionM ?? 0)} m.
        </p>
      )}
      <p className="text-encre-2">{mode === "trajet" ? "Touche la carte pour ajouter un point de passage." : "Touche la carte à l'endroit du lieu."}</p>

      {mode === "lieu" && lieuEnAttente && (
        <form action={ajouterUnLieu} onSubmit={() => setLieuEnAttente(null)} className="space-y-3 rounded-xl border border-ligne bg-fond p-4">
          <p className="text-sm text-encre-2">
            Lieu en {lieuEnAttente.lat.toFixed(5)}, {lieuEnAttente.lon.toFixed(5)}
          </p>
          <input type="hidden" name="lat" value={lieuEnAttente.lat} />
          <input type="hidden" name="lon" value={lieuEnAttente.lon} />
          <Champ libelle="Nom" name="nom" required maxLength={80} />
          <ChampChoix libelle="Type" name="type" defaultValue="camp">
            <option value="camp">Camp</option>
            <option value="helisurface">Hélisurface</option>
            <option value="repere">Repère</option>
          </ChampChoix>
          <Bouton variante="primaire" type="submit" pleineLargeur>
            Enregistrer le lieu
          </Bouton>
        </form>
      )}

      {mode === "trajet" && (
        <section aria-label="Trajet en cours" className="space-y-3 rounded-xl border border-ligne bg-fond p-4">
          <p className="font-medium">
            {points.length} point{points.length > 1 ? "s" : ""} · {formaterDistance(apercu.distanceM)} · environ {formaterDuree(apercu.dureeH)} de
            marche sur le plat
          </p>
          <div className="flex flex-wrap gap-2">
            <Bouton variante="discret" disabled={points.length === 0} onClick={() => setPoints((l) => l.slice(0, -1))}>
              Retirer le dernier point
            </Bouton>
            <Bouton variante="danger" disabled={points.length === 0} onClick={() => setPoints([])}>
              Tout effacer
            </Bouton>
          </div>
          {points.length >= 2 && (
            <form action={enregistrer} onSubmit={() => setPoints([])} className="space-y-3">
              <input type="hidden" name="points" value={JSON.stringify(points)} />
              <Champ libelle="Nom du trajet" name="nom" required maxLength={80} />
              <Bouton variante="primaire" type="submit" pleineLargeur>
                Enregistrer le trajet
              </Bouton>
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
