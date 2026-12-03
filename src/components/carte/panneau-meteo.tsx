"use client";

import { Alerte } from "@/components/ui/alerte";
import { Icone } from "@/components/ui/icones";
import { NIVEAUX_CHALEUR, resumerVue, type PointMeteo } from "@/lib/domain/meteo-carte";
import { COULEURS_CHALEUR, detailPoint, formaterHeure } from "./couches";
import type { MeteoVue } from "./meteo-vue";

const MESSAGES: Record<MeteoVue["etat"], string | null> = {
  attente: null,
  chargement: "Mise à jour de la météo…",
  ok: null,
  "trop-large": "Zone trop grande : zoome pour afficher la météo.",
  "hors-ligne": "Hors ligne : dernières valeurs réelles reçues, voir leur heure.",
  erreur: "Météo indisponible pour le moment.",
};

/** Plus ancienne heure de réception parmi les mailles affichées : l'âge réel des données. */
function plusAncienRecu(points: readonly PointMeteo[]): string | null {
  return points.reduce<string | null>((min, p) => (min === null || p.recuLe < min ? p.recuLe : min), null);
}

/** Résumé d'une ligne pour l'en-tête du panneau replié. */
export function resumeMeteo({ etat, grille }: MeteoVue): string {
  if (!grille || grille.points.length === 0) return MESSAGES[etat] ?? "Météo de la zone visible";
  const r = resumerVue(grille.points);
  const s = r.pointsChauds > 1 ? "s" : "";
  const chauds = r.pointsChauds > 0 ? `${r.pointsChauds} point${s} chaud${s}` : "aucun point chaud";
  return `Jusqu'à ${Math.round(r.temperatureMax)} °C · ${chauds} · rafales ${Math.round(r.rafalesMax)} km/h`;
}

function Legende() {
  return (
    <ul aria-label="Légende des zones de chaleur" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-encre-2">
      {NIVEAUX_CHALEUR.slice(1).map((n, i) => (
        <li key={n} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-3 w-5 rounded-sm ring-1 ring-inset ring-black/15" style={{ background: COULEURS_CHALEUR[i + 1] }} />
          {n}
        </li>
      ))}
    </ul>
  );
}

/** Météo de la zone visible et détail de la maille touchée. */
export function PanneauMeteo({ meteo, choisi }: Readonly<{ meteo: MeteoVue; choisi: PointMeteo | null }>) {
  const message = MESSAGES[meteo.etat];
  const points = meteo.grille?.points ?? [];
  const r = resumerVue(points);
  const recu = plusAncienRecu(points);
  return (
    <section aria-label="Météo en direct" className="space-y-2">
      <h2 className="text-base font-semibold">Météo en direct</h2>
      {message && (
        <p role="status" className="text-sm text-encre-2">
          {message}
        </p>
      )}
      {points.length > 0 && (
        <>
          {r.pointsChauds > 0 ? (
            <Alerte niveau="danger">
              {r.pointsChauds} zone{r.pointsChauds > 1 ? "s" : ""} en danger de chaleur dans la vue (jusqu&apos;à{" "}
              {NIVEAUX_CHALEUR[r.niveauChaleurMax]}). Évite d&apos;y marcher aux heures chaudes.
            </Alerte>
          ) : (
            <p className="flex items-start gap-2 font-medium text-matcha-900">
              <Icone nom="ok" className="mt-0.5 text-matcha-700" />
              Aucune zone en danger de chaleur dans la vue.
            </p>
          )}
          <p className="text-encre-2">
            Maxima : {Math.round(r.temperatureMax)} °C, vent {Math.round(r.ventMax)} km/h, rafales {Math.round(r.rafalesMax)} km/h, UV{" "}
            {Math.round(r.uvMax)}, pluie {r.precipitationMax.toLocaleString("fr-FR")} mm.
          </p>
          {recu && (
            <p className="text-sm text-encre-3">
              Open-Meteo, reçu à {formaterHeure(recu)}
              {meteo.grille && meteo.grille.manquants > 0 ? ` · ${meteo.grille.manquants} maille(s) sans donnée` : ""}. Touche une maille pour le
              détail. Indice de chaleur calculé à l&apos;ombre : au soleil, compte jusqu&apos;à 8 °C de plus.
            </p>
          )}
          <Legende />
        </>
      )}
      {choisi && (
        <dl aria-label="Détail de la maille" className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-xl border border-ligne bg-fond p-3 text-sm">
          {detailPoint(choisi).map((l) => (
            <div key={l.libelle} className="contents">
              <dt className="text-encre-2">{l.libelle}</dt>
              <dd className="font-medium">{l.valeur}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
