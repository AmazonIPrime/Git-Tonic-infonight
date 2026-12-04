"use client";

import type { ReactNode } from "react";
import { Bouton } from "@/components/ui/bouton";
import { cx } from "@/components/ui/classes";
import { Icone } from "@/components/ui/icones";
import { formaterDistanceNav } from "@/lib/domain/navigation";
import { FlecheDirection } from "./fleche";
import type { VueNavigation } from "./use-navigation";

/**
 * Bandeau collé en haut, sous la barre de l'appli (nom « explorateur » et menu, qui restent accessibles et couvrent
 * déjà l'encoche) : pleine largeur, marges latérales de la zone sûre.
 */
export const CADRE_HAUT =
  "pointer-events-none fixed inset-x-0 top-(--hauteur-barre) z-40 pt-3 pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(0.75rem,env(safe-area-inset-left))]";
const BOITE = "pointer-events-auto rounded-2xl border p-4 shadow-md";

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function libelleFleche(vue: VueNavigation, angle: number): string {
  if (vue.repereFleche === "telephone" && vue.consigne) return `Direction : ${vue.consigne}`;
  return `Direction : cap ${Math.round(angle + 360) % 360}°, nord en haut`;
}

function Attente({ erreur }: Readonly<{ erreur: string | null }>) {
  return (
    <section aria-label="Navigation" className={cx(BOITE, "flex items-center gap-3 border-ligne bg-surface text-encre")}>
      <Icone nom={erreur ? "prudence" : "localiser"} taille={28} className={erreur ? "text-prudence" : "text-encre-2"} />
      <p className="text-lg font-semibold">{erreur ?? "Recherche du signal GPS…"}</p>
    </section>
  );
}

/** Le GPS a décroché en route : la flèche et les distances partent de la dernière position reçue. */
function SignalPerdu({ erreur }: Readonly<{ erreur: string | null }>) {
  if (erreur === null) return null;
  return (
    <p role="status" className="mt-2 flex items-start gap-2 rounded-lg bg-prudence-fond px-3 py-2 text-base font-semibold text-prudence-texte">
      <Icone nom="prudence" taille={22} className="mt-0.5 shrink-0" />
      <span>
        {erreur} Indications depuis la dernière position connue.
      </span>
    </p>
  );
}

function HorsItineraire({ vue, surRecalculer, recalculEnCours }: Readonly<{ vue: VueNavigation; surRecalculer: () => void; recalculEnCours: boolean }>) {
  return (
    <section aria-label="Navigation" className={cx(BOITE, "border-prudence/50 bg-prudence-fond text-prudence-texte")}>
      <div className="flex items-center gap-4">
        {vue.angleFleche !== null && <FlecheDirection angle={vue.angleFleche} libelle={libelleFleche(vue, vue.angleFleche)} taille={56} />}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-2xl font-semibold tabular-nums">
            <Icone nom="prudence" taille={24} />
            Hors itinéraire, {formaterDistanceNav(vue.ecartM ?? 0)}
          </p>
          <p className="mt-0.5 text-base font-medium">Suis la flèche pour revenir sur la ligne.</p>
        </div>
      </div>
      <SignalPerdu erreur={vue.erreurGps} />
      <Bouton variante="secondaire" pleineLargeur className="mt-3" onClick={surRecalculer} disabled={recalculEnCours}>
        {recalculEnCours ? "Calcul en cours…" : "Recalculer depuis ici"}
      </Bouton>
    </section>
  );
}

function EnRoute({ vue }: Readonly<{ vue: VueNavigation }>) {
  const i = vue.instruction;
  return (
    <section aria-label="Navigation" className={cx(BOITE, "border-ligne bg-surface text-encre")}>
      <div className="flex items-center gap-4">
        {vue.angleFleche !== null && <FlecheDirection angle={vue.angleFleche} libelle={libelleFleche(vue, vue.angleFleche)} />}
        <div className="min-w-0 flex-1">
          {i && <p className="text-4xl font-semibold tabular-nums">{formaterDistanceNav(i.distanceM)}</p>}
          {i && <p className="text-lg font-semibold">{i.texte}</p>}
        </div>
      </div>
      {(vue.nomCible || vue.consigne) && (
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 border-t border-ligne pt-2">
          {vue.nomCible && <p className="min-w-0 truncate text-base font-medium text-encre-2">Vers {vue.nomCible}</p>}
          {vue.consigne && <p className="text-base font-semibold">{majuscule(vue.consigne)}</p>}
        </div>
      )}
      {vue.repereFleche === "nord" && <p className="mt-1 text-sm text-encre-3">Boussole indisponible : flèche orientée nord en haut.</p>}
      <SignalPerdu erreur={vue.erreurGps} />
    </section>
  );
}

/**
 * Bandeau du haut pendant la navigation : flèche de direction, distance et instruction, prochaine étape ;
 * hors itinéraire, bandeau de prudence avec « Recalculer ». Rien une fois arrivé (EcranArrivee prend le relais).
 * `alerte` : notification de trajet, qui glisse au-dessus de la consigne ; `commandes` : boussole et « Recentrer »,
 * sous la consigne.
 */
export function BandeauNavigation({
  vue,
  surRecalculer,
  recalculEnCours = false,
  complement,
  alerte,
  commandes,
}: Readonly<{ vue: VueNavigation; surRecalculer: () => void; recalculEnCours?: boolean; complement?: ReactNode; alerte?: ReactNode; commandes?: ReactNode }>) {
  if (vue.statut === "arrive") return null;
  let contenu;
  if (vue.statut === "attente") contenu = <Attente erreur={vue.erreurGps} />;
  else if (vue.statut === "hors-itineraire") contenu = <HorsItineraire vue={vue} surRecalculer={surRecalculer} recalculEnCours={recalculEnCours} />;
  else contenu = <EnRoute vue={vue} />;
  return (
    <div data-obstacle-carte="" className={CADRE_HAUT}>
      <div className="mx-auto max-w-xl space-y-2">
        {alerte}
        {contenu}
        {complement && <div className="pointer-events-auto">{complement}</div>}
        {commandes}
      </div>
    </div>
  );
}
