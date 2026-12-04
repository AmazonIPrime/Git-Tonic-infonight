"use client";

import type { ReactNode } from "react";
import { cx } from "@/components/ui/classes";
import { Icone } from "@/components/ui/icones";
import { chaleurRetenue, NIVEAUX_CHALEUR, resumerVue, type PointMeteo } from "@/lib/domain/meteo-carte";
import { ALPHA_NUAGES, formaterHeure, INSECABLE, NUAGES_CHALEUR } from "./couches";
import { rgba } from "./geojson";
import type { MeteoVue } from "./meteo-vue";
import { faitNuit } from "./soleil";

const MESSAGES: Record<MeteoVue["etat"], string | null> = {
  attente: null,
  chargement: "Mise à jour de la météo…",
  ok: null,
  "trop-large": "Zone trop grande : zoome pour la météo.",
  "hors-ligne": "Hors ligne : derniers relevés reçus.",
  erreur: "Météo indisponible pour le moment.",
};

/** Couleur du texte d'alerte par niveau : prudence (1 et 2), danger (3 et 4). */
const TON_NIVEAU = ["text-encre-2", "text-prudence-texte", "text-prudence-texte", "text-danger", "text-danger"];

/** Plus ancienne heure de réception parmi les mailles affichées : l'âge réel des données. */
function plusAncienRecu(points: readonly PointMeteo[]): string | null {
  return points.reduce<string | null>((min, p) => (min === null || p.recuLe < min ? p.recuLe : min), null);
}

/** Nuit sur toute la zone : un UV nul ne dit alors rien d'utile, on écrit « nuit ». */
export function nuitSurLaZone(points: readonly PointMeteo[]): boolean {
  return points.length > 0 && points.every((p) => faitNuit(new Date(p.releveA), p.lat, p.lon));
}

const degres = (v: number) => `${Math.round(v)}${INSECABLE}°C`;
const kmh = (v: number) => `${Math.round(v)}${INSECABLE}km/h`;

function texteChaleur(pointsChauds: number, niveau: number): string {
  const s = pointsChauds > 1 ? "s" : "";
  return `${pointsChauds} point${s} chaud${s} (${NIVEAUX_CHALEUR[niveau]})`;
}

/**
 * Ligne de la feuille fermée : l'alerte de chaleur en tête, à la couleur de son niveau, s'il y en a une ;
 * sinon « 31° max · rafales 58 km/h · aucun point chaud ».
 */
export function resumeMeteo({ etat, grille }: MeteoVue): ReactNode {
  if (!grille || grille.points.length === 0) return <span>{MESSAGES[etat] ?? "Météo de la zone visible"}</span>;
  const r = resumerVue(grille.points);
  const reste = `${Math.round(r.temperatureMax)}° max · rafales ${kmh(r.rafalesMax)}`;
  if (r.pointsChauds === 0) return <span className="tabular-nums">{reste} · aucun point chaud</span>;
  return (
    <span className="tabular-nums">
      <span className={cx("font-semibold", TON_NIVEAU[r.niveauChaleurMax])}>{texteChaleur(r.pointsChauds, r.niveauChaleurMax)}</span> · {reste}
    </span>
  );
}

const PALIERS = NUAGES_CHALEUR.length;
const PREMIER = NUAGES_CHALEUR[1].depuis;
const DERNIER = NUAGES_CHALEUR[PALIERS - 1].depuis;
/** Dégradé de la barre : un segment net par palier, aux mêmes couleurs et à la même transparence que les nuages. */
const DEGRADE = `linear-gradient(to right, ${NUAGES_CHALEUR.map(
  (p, i) => `${rgba(p.couleur, ALPHA_NUAGES)} ${(i * 100) / PALIERS}% ${((i + 1) * 100) / PALIERS}%`,
).join(", ")})`;

/**
 * Légende discrète des nuages de chaleur, posée sur la carte : une barre du froid au chaud, bornée par ses deux
 * extrêmes (« 5° » : en dessous, « 45° » : à partir de). Les nuages suivent la chaleur retenue (voir l'aide du panneau).
 */
export function LegendeNuages() {
  return (
    <div
      data-obstacle-carte=""
      role="img"
      aria-label={`Couleurs des nuages de chaleur : du bleu sous ${PREMIER} °C au rouge sombre à partir de ${DERNIER} °C`}
      className="pointer-events-none absolute bottom-[calc(var(--decalage-bas,0px)+3.5rem)] left-3 z-20 flex items-center gap-1.5 rounded-xl border border-ligne bg-surface/90 px-2.5 py-1.5 text-xs text-encre-2 tabular-nums"
    >
      <span aria-hidden="true">{`<${PREMIER}°`}</span>
      <span aria-hidden="true" className="h-2 w-20 rounded-full" style={{ background: DEGRADE }} />
      <span aria-hidden="true">{`${DERNIER}°+`}</span>
    </div>
  );
}

/** Une mesure en boîte (façon cartes de statistique de Bertillon), chiffres tabulaires. */
function BoiteMesure({ libelle, valeur }: Readonly<{ libelle: string; valeur: string }>) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl border border-ligne bg-creux/50 px-3 py-2.5">
      <dt className="text-xs font-medium text-encre-3">{libelle}</dt>
      <dd className="text-xl font-semibold tracking-[-0.02em] text-encre tabular-nums">{valeur}</dd>
    </div>
  );
}

/** Explication repliée derrière un bouton (i) : pas de paragraphe technique dans la feuille. */
function Aide({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <details className="group text-sm text-encre-2">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-lg px-1 font-medium text-encre-2 hover:text-encre [&::-webkit-details-marker]:hidden">
        <Icone nom="info" taille={18} />
        Comment lire
      </summary>
      <p className="px-1 pb-1">{children}</p>
    </details>
  );
}

/** Météo de la zone visible : alerte, mesures en boîtes, source et heure en une ligne, aide repliée, légende. */
export function PanneauMeteo({ meteo }: Readonly<{ meteo: MeteoVue }>) {
  const message = MESSAGES[meteo.etat];
  const points = meteo.grille?.points ?? [];
  const r = resumerVue(points);
  const recu = plusAncienRecu(points);
  const nuit = nuitSurLaZone(points);
  const ressentiMax = points.length ? Math.max(...points.map(chaleurRetenue)) : 0;
  const manquants = meteo.grille?.manquants ?? 0;
  return (
    <section aria-label="Météo en direct" className="space-y-2.5">
      <h2 className="px-1 text-base font-semibold tracking-[-0.01em]">Météo</h2>
      {message && (
        <p role="status" className="px-1 text-sm text-encre-2">
          {message}
        </p>
      )}
      {points.length > 0 && (
        <>
          {r.pointsChauds > 0 && (
            <p role="status" className={cx("flex items-center gap-2 px-1 font-semibold", TON_NIVEAU[r.niveauChaleurMax])}>
              <Icone nom={r.niveauChaleurMax >= 3 ? "danger" : "prudence"} />
              {texteChaleur(r.pointsChauds, r.niveauChaleurMax)}
            </p>
          )}
          <dl aria-label="Maxima de la zone visible" className="grid grid-cols-2 gap-2">
            <BoiteMesure libelle="Température max" valeur={degres(r.temperatureMax)} />
            <BoiteMesure libelle="Ressenti max" valeur={degres(ressentiMax)} />
            <BoiteMesure libelle="Rafales max" valeur={kmh(r.rafalesMax)} />
            <BoiteMesure libelle="UV max" valeur={nuit ? "— nuit" : String(Math.round(r.uvMax))} />
            {r.precipitationMax > 0 && (
              <BoiteMesure libelle="Pluie max" valeur={`${r.precipitationMax.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}${INSECABLE}mm`} />
            )}
          </dl>
          {recu && (
            <p className="px-1 text-sm text-encre-3 tabular-nums">
              Open-Meteo · {formaterHeure(recu)}
              {manquants > 0 && ` · ${manquants} sans donnée`}
            </p>
          )}
          <Aide>
            Couleurs = chaleur ressentie à l&apos;ombre, du bleu (frais) au rouge (brûlant) ; au soleil, jusqu&apos;à 8{INSECABLE}°C de plus. Touche la carte pour le détail
            d&apos;un endroit.
          </Aide>
        </>
      )}
    </section>
  );
}
