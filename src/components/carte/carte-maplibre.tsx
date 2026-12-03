"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import "./carte.css";
import { AttributionControl, Map as CarteGl, Marker, setWorkerUrl, type MapMouseEvent } from "maplibre-gl";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { cx } from "@/components/ui/classes";
import { useTheme } from "@/components/ui/theme";
import type { Bornes, PointMeteo } from "@/lib/domain/meteo-carte";
import type { PointGps } from "@/lib/domain/trajet";
import { enPixels, estSombre, grandEcran, mouvementReduit, taillePoliceRacine } from "./affichage";
import { ControlesCarte } from "./controles";
import { type Couche, type Fond } from "./couches";
import { COUCHES_METEO, donneesVides, installerCouches, mettreAJour, SOURCES, type DonneesCarte, type IdSource } from "./couches-gl";
import { cleDePoints, collection, emprise, etiquettesMeteo, lignes, lignesTraces, points as pointsGeo, positionGeo, precisionGeo, zonesMeteo, type Collection } from "./geojson";
import { placerEtape, synchroniserLieux } from "./marqueurs";
import { useMeteoVue, vueAssezChangee } from "./meteo-vue";
import { HAUTEUR_FEUILLE_FERMEE, Panneau } from "./panneau";
import { PanneauMeteo, resumeMeteo } from "./panneau-meteo";
import { cleStyle, MONDE, palette, styleDe, VUE_INITIALE, ZOOM_MIN } from "./style";
import type { ProprietesCarte } from "./types";

const CONTENEUR_PAR_DEFAUT = "relative h-[60vh] w-full overflow-hidden rounded-2xl border border-ligne bg-creux shadow-sm";
/** Réserve par défaut sous la feuille : sur téléphone seulement, le panneau devient latéral sur grand écran. */
const RESERVE_FEUILLE = "[--decalage-bas:4.5rem] md:[--decalage-bas:0px]";
/** Marges du cadrage d'un itinéraire, en plus de la réserve du bas : place des contrôles à droite. */
const MARGES_CADRAGE = { top: 72, bottom: 48, left: 48, right: 80 };
const VIDE: readonly never[] = [];
/** Zoom de marche (échelle de la rue) quand on active le suivi depuis une vue large. */
const ZOOM_SUIVI = 14;

/**
 * Le moteur charge son « worker » à part : l'URL écrite ainsi est reconnue par le bundler, qui publie
 * le fichier avec les ressources statiques de l'appli (même origine).
 */
let travailleurConfigure = false;
function configurerTravailleur() {
  if (travailleurConfigure) return;
  travailleurConfigure = true;
  setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
}

type Rappels = {
  surClic?: (p: PointGps) => void;
  surSuivi?: (suivre: boolean) => void;
  choisir: (indice: number) => void;
  surVue: (b: Bornes) => void;
};

/** État interneRef hors React : lu par les gestionnaires d'événements de la carte, jamais pendant le rendu. */
type Interne = {
  donnees: DonneesCarte;
  rappels: Rappels;
  style: { cle: string; sombre: boolean };
  meteo: boolean;
  vue: Bornes | null;
  lieux: Map<number, { marqueur: Marker; cle: string }>;
  depart: Marker | null;
  arrivee: Marker | null;
  centre: string;
  cadre: string;
  /** Vrai dès le premier relevé suivi : les suivants ne font que déplacer la carte, sans toucher au zoom choisi. */
  suiviEngage: boolean;
};

function creerInterne(): Interne {
  return {
    donnees: donneesVides(),
    rappels: { choisir: () => undefined, surVue: () => undefined },
    style: { cle: "", sombre: false },
    meteo: false,
    vue: null,
    lieux: new Map(),
    depart: null,
    arrivee: null,
    centre: "",
    cadre: "",
    suiviEngage: false,
  };
}

const fabriqueMarqueur = (element: HTMLElement) => new Marker({ element, anchor: "center" });

function bornesVisibles(carte: CarteGl): Bornes {
  const b = carte.getBounds();
  return { nord: Math.min(90, b.getNorth()), sud: Math.max(-90, b.getSouth()), est: Math.min(180, b.getEast()), ouest: Math.max(-180, b.getWest()) };
}

/** Signale la zone visible à la météo, seulement si elle a assez changé (un petit glisser ne redemande rien). */
function signalerVue(carte: CarteGl, i: Interne) {
  if (!i.meteo) return;
  const b = bornesVisibles(carte);
  if (!vueAssezChangee(i.vue, b)) return;
  i.vue = b;
  i.rappels.surVue(b);
}

/** Un toucher sur une maille météo l'affiche en détail ; ailleurs, il donne le point touché à la page. */
function cliquer(carte: CarteGl, e: MapMouseEvent, r: Rappels) {
  const couches = COUCHES_METEO.filter((id) => carte.getLayer(id));
  const touche = couches.length > 0 ? carte.queryRenderedFeatures(e.point, { layers: couches })[0] : undefined;
  const indice: unknown = touche?.properties?.i;
  if (typeof indice === "number") r.choisir(indice);
  else r.surClic?.({ lat: e.lngLat.lat, lon: e.lngLat.lng });
}

/** Une seule instance de carte : monde borné, sans rotation (on tient le téléphone, le nord reste en haut). */
function creerCarte(conteneur: HTMLElement, interneRef: RefObject<Interne>): CarteGl {
  configurerTravailleur();
  const sombre = estSombre();
  interneRef.current.style = { cle: cleStyle("plan", sombre), sombre };
  const carte = new CarteGl({
    container: conteneur,
    style: styleDe("plan", sombre),
    center: VUE_INITIALE.center,
    zoom: VUE_INITIALE.zoom,
    minZoom: ZOOM_MIN,
    maxBounds: MONDE,
    renderWorldCopies: false,
    attributionControl: false,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
  });
  carte.touchZoomRotate.disableRotation();
  carte.keyboard.disableRotation();
  // Mentions obligatoires (OpenStreetMap, OpenFreeMap, Esri) dans un bouton « i », sans le préfixe du moteur.
  carte.addControl(new AttributionControl({ compact: true }), "bottom-left");
  // Gestionnaires posés une fois : ils lisent l'état courant dans `interneRef`.
  carte.on("style.load", () => installerCouches(carte, interneRef.current.donnees, palette(interneRef.current.style.sombre)));
  carte.on("click", (e) => cliquer(carte, e, interneRef.current.rappels));
  carte.on("dragstart", (e) => {
    if (e.originalEvent) interneRef.current.rappels.surSuivi?.(false);
  });
  carte.on("moveend", () => signalerVue(carte, interneRef.current));
  return carte;
}

/** Envoie une donnée à sa source quand elle change (setData), sans toucher aux couches. */
function useSource(carte: CarteGl | null, interneRef: RefObject<Interne>, id: IdSource, valeur: Collection) {
  useEffect(() => mettreAJour(carte, interneRef.current.donnees, id, valeur), [carte, interneRef, id, valeur]);
}

/** Recharge le fond quand le thème ou le fond choisi change ; les couches de l'appli reviennent sur « style.load ». */
function useStyle(carte: CarteGl | null, interneRef: RefObject<Interne>, fond: Fond, sombre: boolean) {
  useEffect(() => {
    const cle = cleStyle(fond, sombre);
    if (!carte || cle === interneRef.current.style.cle) return;
    interneRef.current.style = { cle, sombre };
    carte.setStyle(styleDe(fond, sombre), { diff: false });
  }, [carte, interneRef, fond, sombre]);
}

/** Suivi : la carte avance avec la position (zoom de marche au premier relevé suivi), sans animation si l'utilisateur la refuse. */
function useSuivi(carte: CarteGl | null, interneRef: RefObject<Interne>, suivre: boolean, position: PointGps | null) {
  useEffect(() => {
    if (!suivre) interneRef.current.suiviEngage = false;
    if (!carte || !suivre || !position) return;
    const zoom = interneRef.current.suiviEngage ? carte.getZoom() : Math.max(carte.getZoom(), ZOOM_SUIVI);
    interneRef.current.suiviEngage = true;
    carte.easeTo({ center: [position.lon, position.lat], zoom, duration: mouvementReduit() ? 0 : 600 });
  }, [carte, interneRef, suivre, position]);
}

/** Recentre une fois par changement réel de valeur (une nouvelle position identique ne refait rien). */
function useCentrer(carte: CarteGl | null, interneRef: RefObject<Interne>, cible: PointGps | null) {
  useEffect(() => {
    const cle = cible ? cleDePoints([cible]) : "";
    if (!carte || !cible || cle === interneRef.current.centre) return;
    interneRef.current.centre = cle;
    carte.flyTo({ center: [cible.lon, cible.lat], zoom: Math.max(carte.getZoom(), 13), animate: !mouvementReduit() });
  }, [carte, interneRef, cible]);
}

/** Cadre l'itinéraire une fois quand il change, au-dessus de la feuille (marge du bas de la carte). */
function useCadrer(carte: CarteGl | null, interneRef: RefObject<Interne>, cadre: readonly PointGps[] | null) {
  useEffect(() => {
    const cle = cadre ? cleDePoints(cadre) : "";
    const zone = cadre ? emprise(cadre) : null;
    if (!carte || !zone || cle === interneRef.current.cadre) return;
    interneRef.current.cadre = cle;
    carte.fitBounds(zone, { padding: MARGES_CADRAGE, maxZoom: 15, animate: !mouvementReduit() });
  }, [carte, interneRef, cadre]);
}

/** Marge basse de la carte (centre et cadrages au-dessus de la feuille), recalculée quand la fenêtre change. */
function useMargeBasse(carte: CarteGl | null, reserve: string, telephoneSeulement: boolean) {
  useEffect(() => {
    if (!carte) return;
    const appliquer = () => {
      const bas = telephoneSeulement && grandEcran() ? 0 : enPixels(reserve, taillePoliceRacine());
      carte.setPadding({ top: 0, right: 0, left: 0, bottom: bas });
    };
    appliquer();
    window.addEventListener("resize", appliquer);
    return () => window.removeEventListener("resize", appliquer);
  }, [carte, reserve, telephoneSeulement]);
}

/** Lieux et pastilles A et B, mis à jour sur place. */
function useMarqueurs(carte: CarteGl | null, interneRef: RefObject<Interne>, p: Pick<ProprietesCarte, "lieux" | "depart" | "arrivee">) {
  const { lieux = VIDE, depart, arrivee } = p;
  useEffect(() => {
    if (carte) synchroniserLieux(carte, lieux, interneRef.current.lieux, fabriqueMarqueur);
  }, [carte, interneRef, lieux]);
  useEffect(() => {
    if (carte) interneRef.current.depart = placerEtape(carte, interneRef.current.depart, depart, "A", fabriqueMarqueur);
  }, [carte, interneRef, depart]);
  useEffect(() => {
    if (carte) interneRef.current.arrivee = placerEtape(carte, interneRef.current.arrivee, arrivee, "B", fabriqueMarqueur);
  }, [carte, interneRef, arrivee]);
}

/** Toutes les sources GeoJSON de l'appli, recalculées seulement quand leur entrée change. */
function useSources(carte: CarteGl | null, interneRef: RefObject<Interne>, p: ProprietesCarte, meteo: { points: readonly PointMeteo[]; pas: number } | null, couche: Couche, zones: boolean) {
  const { points = VIDE, traces = VIDE, itineraire = VIDE, position = null, precisionM = null } = p;
  useSource(carte, interneRef, SOURCES.traces, useMemo(() => lignesTraces(traces), [traces]));
  useSource(carte, interneRef, SOURCES.trajet, useMemo(() => lignes([points]), [points]));
  useSource(carte, interneRef, SOURCES.trajetPoints, useMemo(() => pointsGeo(points), [points]));
  useSource(carte, interneRef, SOURCES.itineraire, useMemo(() => lignes([itineraire]), [itineraire]));
  useSource(carte, interneRef, SOURCES.position, useMemo(() => positionGeo(position), [position]));
  useSource(carte, interneRef, SOURCES.precision, useMemo(() => precisionGeo(position, precisionM), [position, precisionM]));
  useSource(carte, interneRef, SOURCES.meteoZones, useMemo(() => (meteo && zones ? zonesMeteo(meteo.points, meteo.pas) : collection()), [meteo, zones]));
  useSource(carte, interneRef, SOURCES.meteoEtiquettes, useMemo(() => (meteo ? etiquettesMeteo(meteo.points, couche) : collection()), [meteo, couche]));
}

export default function CarteMaplibre(proprietes: Readonly<ProprietesCarte>) {
  const {
    position = null,
    surClic,
    centrerSur = null,
    meteo = false,
    surLocaliser,
    localisationEnCours,
    classeConteneur = CONTENEUR_PAR_DEFAUT,
    titrePanneau = "Météo de la zone",
    panneau,
    suivre = false,
    surSuivi,
    cadrer = null,
    controles = "complets",
    decalageBas,
  } = proprietes;
  const [carte, setCarte] = useState<CarteGl | null>(null);
  const sombre = useTheme().theme === "sombre";
  const [fond, setFond] = useState<Fond>("plan");
  const [couche, setCouche] = useState<Couche>("temperature");
  const [zones, setZones] = useState(true);
  const [plein, setPlein] = useState(false);
  const [bornes, setBornes] = useState<Bornes | null>(null);
  const [choisi, setChoisi] = useState<PointMeteo | null>(null);
  const donneesMeteo = useMeteoVue(bornes, meteo);
  const grille = meteo ? donneesMeteo.grille : null;
  const interneRef = useRef<Interne>(creerInterne());

  // Rappels et état lus par les événements de la carte : toujours les derniers.
  useEffect(() => {
    interneRef.current.rappels = { surClic, surSuivi, choisir: (i) => setChoisi(grille?.points[i] ?? null), surVue: setBornes };
  }, [surClic, surSuivi, grille]);

  // Montage : une carte par conteneur, détruite au démontage (marqueurs et clés oubliés avec elle).
  const monter = useCallback((conteneur: HTMLDivElement | null) => {
    if (!conteneur) return;
    const nouvelle = creerCarte(conteneur, interneRef);
    setCarte(nouvelle);
    return () => {
      nouvelle.remove();
      Object.assign(interneRef.current, { lieux: new Map(), depart: null, arrivee: null, centre: "", cadre: "", vue: null, suiviEngage: false });
      setCarte(null);
    };
  }, []);

  useStyle(carte, interneRef, fond, sombre);
  useSources(carte, interneRef, proprietes, grille, couche, zones);
  useMarqueurs(carte, interneRef, proprietes);
  useSuivi(carte, interneRef, suivre, position);
  useCentrer(carte, interneRef, centrerSur);
  useCadrer(carte, interneRef, cadrer);

  // La météo suit la zone visible : première demande dès que la carte et la météo sont là.
  useEffect(() => {
    interneRef.current.meteo = meteo;
    if (carte && meteo) signalerVue(carte, interneRef.current);
  }, [carte, meteo]);

  // La carte change de taille en plein écran : le moteur recalcule son cadre.
  useEffect(() => {
    carte?.resize();
  }, [carte, plein]);

  const avecPanneau = meteo || panneau !== undefined;
  const reserve = decalageBas ?? (avecPanneau ? HAUTEUR_FEUILLE_FERMEE : "0px");
  useMargeBasse(carte, reserve, decalageBas === undefined);
  // Réserve fournie par la page : partout ; réserve de la feuille : sur téléphone seulement (le panneau est latéral au-delà).
  const reserveParDefaut = decalageBas === undefined && avecPanneau;
  const styleReserve = reserveParDefaut ? undefined : ({ "--decalage-bas": reserve } as CSSProperties);

  return (
    <div data-fond={fond} style={styleReserve} className={cx(plein ? "fixed inset-0 z-[1100] bg-fond" : classeConteneur, reserveParDefaut && RESERVE_FEUILLE, avecPanneau && "carte-panneau-lateral")}>
      <div ref={monter} className="carte-gl h-full w-full" />
      <ControlesCarte
        mode={controles}
        fond={fond}
        surFond={setFond}
        meteo={meteo}
        couche={couche}
        surCouche={setCouche}
        zones={zones}
        surZones={setZones}
        surZoom={(sens) => (sens > 0 ? carte?.zoomIn() : carte?.zoomOut())}
        plein={plein}
        surPlein={setPlein}
        surLocaliser={surLocaliser}
        localisationEnCours={localisationEnCours}
        suivre={suivre}
        surSuivi={surSuivi}
      />
      {avecPanneau && (
        <Panneau titre={titrePanneau} resume={meteo ? resumeMeteo(donneesMeteo) : null}>
          {meteo && <PanneauMeteo meteo={donneesMeteo} choisi={choisi} />}
          {panneau}
        </Panneau>
      )}
    </div>
  );
}
