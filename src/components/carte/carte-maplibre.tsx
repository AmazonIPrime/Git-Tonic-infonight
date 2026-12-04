"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import "./carte.css";
import { AttributionControl, Map as CarteGl, Marker, Popup, setWorkerUrl, type LngLat } from "maplibre-gl";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { cx } from "@/components/ui/classes";
import { useTheme } from "@/components/ui/theme";
import { NIVEAUX_CHALEUR, niveauChaleur, type Bornes, type PointMeteo } from "@/lib/domain/meteo-carte";
import type { PointGps } from "@/lib/domain/trajet";
import { enPixels, estSombre, grandEcran, mouvementReduit, taillePoliceRacine } from "./affichage";
import { ControlesCarte } from "./controles";
import { detailPoint, INSECABLE, type Couche, type Fond } from "./couches";
import {
  appliquerOpaciteZones,
  COUCHE_EAU,
  donneesVides,
  installerCouches,
  mettreAJour,
  remplacerZones,
  SOURCES,
  type DonneesCarte,
  type EtatZones,
  type IdSource,
} from "./couches-gl";
import { cleDePoints, collection, emprise, etiquettesMeteo, lignes, lignesTraces, points as pointsGeo, positionGeo, precisionGeo, zonesMeteo, type Collection } from "./geojson";
import { classerMailles, cleMaille, mailleTouchee, memesElements, obstaclesSur } from "./mailles";
import { AUCUNE_PLACE_ETAPE, elementBulleMeteo, placerEtape, synchroniserEtapes, synchroniserLieux, type PlacesEtapes } from "./marqueurs";
import { doitRedemander, useMeteoVue, zoneDemandee, type ZoneMeteo } from "./meteo-vue";
import { HAUTEUR_FEUILLE_FERMEE, Panneau } from "./panneau";
import { LegendeNuages, nuitSurLaZone, PanneauMeteo, resumeMeteo } from "./panneau-meteo";
import { cleStyle, MONDE, palette, styleDe, VUE_INITIALE, ZOOM_MIN } from "./style";
import type { ProprietesCarte } from "./types";

const CONTENEUR_PAR_DEFAUT = "relative h-[60vh] w-full overflow-hidden rounded-2xl border border-ligne bg-creux shadow-sm";
/** Réserve par défaut sous la feuille : sur téléphone seulement, le panneau devient latéral sur grand écran. */
const RESERVE_FEUILLE = "[--decalage-bas:4.5rem] md:[--decalage-bas:0px]";
/**
 * Marges du cadrage d'un itinéraire, en plus de la réserve du bas : la rangée « Où aller ? » en haut (60 px) et la
 * pastille A dessous, la place des contrôles à droite.
 */
const MARGES_CADRAGE = { top: 100, bottom: 48, left: 48, right: 80 };
const VIDE: readonly never[] = [];
/** Libellés des boutons du moteur, en français (lus par les lecteurs d'écran). */
const LIBELLES_MOTEUR = {
  "AttributionControl.ToggleAttribution": "Afficher les sources de la carte",
  "Popup.Close": "Fermer",
  "Map.Title": "Carte",
};
/** Zoom de marche (échelle de la rue) quand on active le suivi depuis une vue large. */
const ZOOM_SUIVI = 14;
/**
 * Mode immersif : plan rapproché (zoom 17, on peut s'approcher jusqu'à 18), carte inclinée de 50°, point GPS bas dans
 * la zone utile (la moitié haute est de la route devant soi). Le minimum est le zoom visé : le zoom lu pendant que la
 * carte s'approche (premiers relevés) est plus bas, et un minimum plus bas l'arrêterait en chemin.
 */
const ZOOM_NAVIGATION = { min: 17, max: 18 } as const;
const INCLINAISON_NAVIGATION = 50;
const PART_HAUTE_NAVIGATION = 0.5;
/** Hors itinéraire : marge haute (sous le bandeau) et latérale du cadrage de la position et du point de retour. */
const PART_HAUTE_HORS_ITINERAIRE = 0.3;
const MARGE_COTES_HORS_ITINERAIRE = 48;
const DUREE_NAVIGATION_MS = 1000;
/** Mouvement régulier d'un relevé au suivant (pas d'accélération à chaque point). */
const lineaire = (t: number) => t;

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
  /** Toucher sans surClic : bulle de la maille météo touchée. */
  toucher: (p: LngLat) => void;
  surVue: (b: Bornes) => void;
  /** Carte immobile et rendue : classement des mailles (eau, place à l'écran). */
  surRepos: () => void;
};

/** État interneRef hors React : lu par les gestionnaires d'événements de la carte, jamais pendant le rendu. */
type Interne = {
  donnees: DonneesCarte;
  rappels: Rappels;
  style: { cle: string; sombre: boolean };
  meteo: boolean;
  /** Zone de météo déjà demandée (plus large que la vue) et zoom au moment de la demande. */
  zone: ZoneMeteo | null;
  /** Jeu de zones de chaleur affiché, opacité et durée du fondu. */
  zones: EtatZones;
  /** Mailles déjà classées : vrai si sur l'eau (lu à l'écran dans la couche d'eau). */
  eau: Map<string, boolean>;
  bulle: Popup | null;
  lieux: Map<number, { marqueur: Marker; cle: string }>;
  depart: Marker | null;
  arrivee: Marker | null;
  etapes: PlacesEtapes;
  centre: string;
  cadre: string;
  /** Vrai dès le premier relevé suivi : les suivants ne font que déplacer la carte, sans toucher au zoom choisi. */
  suiviEngage: boolean;
};

function creerInterne(): Interne {
  return {
    donnees: donneesVides(),
    rappels: { toucher: () => undefined, surVue: () => undefined, surRepos: () => undefined },
    style: { cle: "", sombre: false },
    meteo: false,
    zone: null,
    zones: { actif: "a", opacite: 1, fonduMs: 300 },
    eau: new Map(),
    bulle: null,
    lieux: new Map(),
    depart: null,
    arrivee: null,
    etapes: AUCUNE_PLACE_ETAPE,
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

/**
 * Demande la météo d'une zone plus large que la vue, et seulement quand la vue en sort ou que le zoom change
 * de plus d'un niveau : un glisser ordinaire garde les formes déjà là.
 */
function signalerVue(carte: CarteGl, i: Interne) {
  if (!i.meteo) return;
  const vue = bornesVisibles(carte);
  const zoom = carte.getZoom();
  if (!doitRedemander(i.zone, vue, zoom)) return;
  i.zone = { bornes: zoneDemandee(vue), zoom };
  i.rappels.surVue(i.zone.bornes);
}

/** Un toucher donne le point à la page si elle l'attend (tracé, choix d'une arrivée) ; sinon, il ouvre la bulle météo. */
function cliquer(e: { lngLat: LngLat }, r: Rappels) {
  if (r.surClic) r.surClic({ lat: e.lngLat.lat, lon: e.lngLat.lng });
  else r.toucher(e.lngLat);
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
    // Fondu des étiquettes qui apparaissent ou disparaissent ; aucun si l'utilisateur refuse les animations.
    fadeDuration: mouvementReduit() ? 0 : 300,
    locale: LIBELLES_MOTEUR,
  });
  carte.touchZoomRotate.disableRotation();
  carte.keyboard.disableRotation();
  // Mentions obligatoires (OpenStreetMap, OpenFreeMap, Esri) dans un bouton « i », sans le préfixe du moteur.
  carte.addControl(new AttributionControl({ compact: true }), "bottom-left");
  // Le moteur déplie les mentions à leur première mise à jour : on les replie (bouton « i »), elles cachaient les boutons.
  const replier = () => {
    const mentions = conteneur.querySelector(".maplibregl-compact-show");
    if (!mentions) return;
    mentions.classList.remove("maplibregl-compact-show");
    carte.off("styledata", replier);
    carte.off("sourcedata", replier);
  };
  carte.on("styledata", replier);
  carte.on("sourcedata", replier);
  // Gestionnaires posés une fois : ils lisent l'état courant dans `interneRef`.
  carte.on("style.load", () => installerCouches(carte, interneRef.current.donnees, palette(interneRef.current.style.sombre), interneRef.current.zones));
  carte.on("click", (e) => cliquer(e, interneRef.current.rappels));
  carte.on("idle", () => interneRef.current.rappels.surRepos());
  carte.on("dragstart", (e) => {
    if (e.originalEvent) interneRef.current.rappels.surSuivi?.(false);
  });
  carte.on("moveend", () => signalerVue(carte, interneRef.current));
  interneRef.current.zones = { ...interneRef.current.zones, fonduMs: mouvementReduit() ? 0 : 300 };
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

type CameraNavigation = {
  actif: boolean;
  cap: number | null;
  /** Point où rejoindre la ligne, hors itinéraire seulement. */
  retour: PointGps | null;
  suivre: boolean;
  position: PointGps | null;
  reserve: string;
};

/**
 * Caméra de navigation : à chaque relevé (et chaque changement de cap), la carte avance avec l'explorateur, tournée
 * dans son sens de marche, inclinée, son point placé bas dans la zone utile (au-dessus du pied). Hors itinéraire, elle
 * cadre à plat la position et le point de retour sur la ligne, entre le bandeau et le pied : la ligne reste visible.
 * Un glisser coupe le suivi (le bouton de position le relance). À la sortie, nord en haut et carte à plat, d'un coup :
 * le suivi ordinaire reprend juste après. Sans animation si l'utilisateur les refuse.
 */
function useCameraNavigation(carte: CarteGl | null, { actif, cap, retour, suivre, position, reserve }: CameraNavigation) {
  useEffect(() => {
    if (!carte || !actif) return;
    return () => {
      carte.jumpTo({ bearing: 0, pitch: 0, padding: { top: 0, right: 0, left: 0, bottom: carte.getPadding().bottom } });
    };
  }, [carte, actif]);
  useEffect(() => {
    if (!carte || !actif || !suivre || !position) return;
    const hauteur = carte.getContainer().clientHeight;
    const bas = enPixels(reserve, taillePoliceRacine());
    const duration = mouvementReduit() ? 0 : DUREE_NAVIGATION_MS;
    const bearing = cap ?? carte.getBearing();
    const zone = retour ? emprise([position, retour]) : null;
    if (zone) {
      const cote = MARGE_COTES_HORS_ITINERAIRE;
      carte.fitBounds(zone, {
        padding: { top: Math.round(hauteur * PART_HAUTE_HORS_ITINERAIRE), right: cote, left: cote, bottom: bas + cote },
        absolutePadding: true,
        bearing,
        pitch: 0,
        maxZoom: ZOOM_NAVIGATION.min,
        linear: true,
        duration,
      });
      return;
    }
    carte.easeTo({
      center: [position.lon, position.lat],
      bearing,
      pitch: INCLINAISON_NAVIGATION,
      zoom: Math.min(ZOOM_NAVIGATION.max, Math.max(ZOOM_NAVIGATION.min, carte.getZoom())),
      padding: { top: Math.round(hauteur * PART_HAUTE_NAVIGATION), right: 0, left: 0, bottom: bas },
      duration,
      easing: lineaire,
    });
  }, [carte, actif, cap, retour, suivre, position, reserve]);
}

/** Marge basse de la carte (centre et cadrages au-dessus de la feuille), recalculée quand la fenêtre change. */
function useMargeBasse(carte: CarteGl | null, reserve: string, telephoneSeulement: boolean) {
  useEffect(() => {
    if (!carte) return;
    let applique: number | null = null;
    const appliquer = () => {
      const bas = telephoneSeulement && grandEcran() ? 0 : enPixels(reserve, taillePoliceRacine());
      // Seulement si elle change : setPadding arrête le mouvement en cours (barre d'adresse du téléphone qui bouge).
      if (bas === applique) return;
      applique = bas;
      carte.setPadding({ top: 0, right: 0, left: 0, bottom: bas });
    };
    appliquer();
    window.addEventListener("resize", appliquer);
    return () => window.removeEventListener("resize", appliquer);
  }, [carte, reserve, telephoneSeulement]);
}

/** Lieux, pastilles A et B et étapes numérotées, mis à jour sur place. */
function useMarqueurs(carte: CarteGl | null, interneRef: RefObject<Interne>, p: Pick<ProprietesCarte, "lieux" | "depart" | "arrivee" | "etapes">) {
  const { lieux = VIDE, depart, arrivee, etapes = VIDE } = p;
  useEffect(() => {
    if (carte) interneRef.current.etapes = synchroniserEtapes(carte, etapes, interneRef.current.etapes, fabriqueMarqueur);
  }, [carte, interneRef, etapes]);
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
function useSources(carte: CarteGl | null, interneRef: RefObject<Interne>, p: ProprietesCarte) {
  const { points = VIDE, traces = VIDE, itineraire = VIDE, position = null, precisionM = null } = p;
  useSource(carte, interneRef, SOURCES.traces, useMemo(() => lignesTraces(traces), [traces]));
  useSource(carte, interneRef, SOURCES.trajet, useMemo(() => lignes([points]), [points]));
  useSource(carte, interneRef, SOURCES.trajetPoints, useMemo(() => pointsGeo(points), [points]));
  useSource(carte, interneRef, SOURCES.itineraire, useMemo(() => lignes([itineraire]), [itineraire]));
  useSource(carte, interneRef, SOURCES.position, useMemo(() => positionGeo(position), [position]));
  useSource(carte, interneRef, SOURCES.precision, useMemo(() => precisionGeo(position, precisionM), [position, precisionM]));
}

/** Sur l'imagerie satellite, les nuages sont un peu moins couvrants (leur transparence propre reste lisible). */
const OPACITE_SATELLITE = 0.85;
/** Classement terre/eau ignoré hors satellite : le plan découpe la côte avec la couche d'eau, rien à recalculer. */
const SANS_EAU: ReadonlyMap<string, boolean> = new Map();

type GrilleAffichee = { points: readonly PointMeteo[]; pas: number } | null;

/**
 * Zones de chaleur en formes lissées. Les nouvelles formes vont dans le jeu masqué puis passent en fondu croisé :
 * l'ancienne météo reste visible jusqu'à l'arrivée de la nouvelle. En satellite (pas d'eau peinte pour découper la
 * côte), les mailles sur l'eau sont écartées des formes.
 */
function useZones(carte: CarteGl | null, interneRef: RefObject<Interne>, grille: GrilleAffichee, actives: boolean, fond: Fond, eau: ReadonlyMap<string, boolean>) {
  const valeur = useMemo(() => {
    if (!grille || !actives) return collection();
    return zonesMeteo(grille.points, grille.pas, fond === "satellite" ? (p) => eau.get(cleMaille(p)) === true : undefined);
  }, [grille, actives, fond, eau]);
  useEffect(() => {
    const i = interneRef.current;
    i.zones = remplacerZones(carte, i.donnees, i.zones, valeur);
  }, [carte, interneRef, valeur]);
  // Moins couvrant sur l'imagerie satellite.
  useEffect(() => {
    const i = interneRef.current;
    i.zones = { ...i.zones, opacite: fond === "satellite" ? OPACITE_SATELLITE : 1 };
    appliquerOpaciteZones(carte, i.zones);
  }, [carte, interneRef, fond]);
}

/** Bulle d'une maille météo : une seule à la fois, fermée sur l'eau ou hors de la grille. */
function ouvrirBulle(carte: CarteGl, i: Interne, grille: GrilleAffichee, p: LngLat) {
  const maille = grille ? mailleTouchee(grille.points, grille.pas, { lat: p.lat, lon: p.lng }) : null;
  if (!maille || i.eau.get(cleMaille(maille)) !== false) {
    i.bulle?.remove();
    return;
  }
  const titre = `${Math.round(maille.temperature)}${INSECABLE}°C · ${NIVEAUX_CHALEUR[niveauChaleur(maille)]}`;
  i.bulle ??= new Popup({ closeButton: true, closeOnClick: false, maxWidth: "17rem", className: "popup-meteo", offset: 8 });
  i.bulle
    .setLngLat([maille.lon, maille.lat])
    .setDOMContent(elementBulleMeteo(titre, detailPoint(maille, nuitSurLaZone([maille]))))
    .addTo(carte);
}

/** Classe les mailles à l'écran (carte immobile) : eau ou terre, place pour une étiquette entière hors des boutons. */
function classer(carte: CarteGl, i: Interne, grille: GrilleAffichee) {
  if (!grille) return null;
  const conteneur = carte.getContainer();
  const cadre = { gauche: 0, haut: 0, droite: conteneur.clientWidth, bas: conteneur.clientHeight };
  const avecEau = Boolean(carte.getLayer(COUCHE_EAU));
  return classerMailles(
    grille.points,
    (p) => carte.project([p.lon, p.lat]),
    (s) => avecEau && carte.queryRenderedFeatures([s.x, s.y], { layers: [COUCHE_EAU] }).length > 0,
    cadre,
    obstaclesSur(conteneur, document.querySelectorAll("[data-obstacle-carte], .maplibregl-ctrl-attrib")),
    i.eau,
  );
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
    resumePanneau,
    ouvrirPanneau,
    navigation = null,
    masquerPanneau = false,
  } = proprietes;
  const enNavigation = navigation !== null;
  const [carte, setCarte] = useState<CarteGl | null>(null);
  const sombre = useTheme().theme === "sombre";
  const [fond, setFond] = useState<Fond>("plan");
  const [couche, setCouche] = useState<Couche>("temperature");
  const [zones, setZones] = useState(true);
  const [plein, setPlein] = useState(false);
  const [bornes, setBornes] = useState<Bornes | null>(null);
  const [visibles, setVisibles] = useState<ReadonlySet<string>>(() => new Set());
  /** Copie du classement terre/eau, pour recalculer les formes quand il s'enrichit. */
  const [eau, setEau] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const donneesMeteo = useMeteoVue(bornes, meteo);
  const grille = meteo ? donneesMeteo.grille : null;
  const interneRef = useRef<Interne>(creerInterne());

  // Rappels et état lus par les événements de la carte : toujours les derniers.
  useEffect(() => {
    interneRef.current.rappels = {
      surClic,
      surSuivi,
      surVue: setBornes,
      toucher: (p) => {
        if (carte) ouvrirBulle(carte, interneRef.current, grille, p);
      },
      surRepos: () => {
        const c = carte ? classer(carte, interneRef.current, grille) : null;
        if (!c) return;
        setVisibles((avant) => (memesElements(avant, c.visibles) ? avant : c.visibles));
        if (c.nouvelles) setEau(new Map(interneRef.current.eau));
      },
    };
  }, [carte, surClic, surSuivi, grille]);

  // Montage : une carte par conteneur, détruite au démontage (marqueurs et clés oubliés avec elle).
  const monter = useCallback((conteneur: HTMLDivElement | null) => {
    if (!conteneur) return;
    const nouvelle = creerCarte(conteneur, interneRef);
    setCarte(nouvelle);
    return () => {
      nouvelle.remove();
      Object.assign(interneRef.current, { lieux: new Map(), depart: null, arrivee: null, etapes: AUCUNE_PLACE_ETAPE, centre: "", cadre: "", zone: null, bulle: null, suiviEngage: false });
      setCarte(null);
    };
  }, []);

  useStyle(carte, interneRef, fond, sombre);
  useSources(carte, interneRef, proprietes);
  useZones(carte, interneRef, grille, zones, fond, fond === "satellite" ? eau : SANS_EAU);
  // Étiquettes des seules mailles classées terre et placées entières dans la zone utile de l'écran.
  const etiquettes = useMemo(
    () => (grille ? etiquettesMeteo(grille.points, couche, (k) => visibles.has(cleMaille(grille.points[k]))) : collection()),
    [grille, couche, visibles],
  );
  useSource(carte, interneRef, SOURCES.meteoEtiquettes, etiquettes);
  useMarqueurs(carte, interneRef, proprietes);
  // Marge basse et cadre AVANT les mouvements de caméra : setPadding (un jumpTo) arrêterait un easeTo lancé avant lui.
  // La carte change de taille en plein écran : le moteur recalcule son cadre.
  useEffect(() => {
    carte?.resize();
  }, [carte, plein]);
  const avecPanneau = !masquerPanneau && (meteo || panneau !== undefined);
  const reserve = decalageBas ?? (avecPanneau ? HAUTEUR_FEUILLE_FERMEE : "0px");
  useMargeBasse(carte, reserve, decalageBas === undefined);
  // En navigation, la caméra de navigation remplace le suivi et les cadrages (leurs mouvements se battraient).
  useSuivi(carte, interneRef, suivre && !enNavigation, position);
  useCentrer(carte, interneRef, centrerSur);
  useCadrer(carte, interneRef, enNavigation ? null : cadrer);
  useCameraNavigation(carte, { actif: enNavigation, cap: navigation?.cap ?? null, retour: navigation?.retour ?? null, suivre, position, reserve });

  // Zone trop grande : la grille est effacée, la zone « déjà demandée » est oubliée, sinon re-zoomer d'un niveau
  // sans sortir de cette zone ne redemanderait rien et les nuages ne reviendraient jamais.
  const tropLarge = donneesMeteo.etat === "trop-large";
  useEffect(() => {
    if (tropLarge) interneRef.current.zone = null;
  }, [tropLarge]);

  // La météo suit la zone visible : première demande dès que la carte et la météo sont là.
  useEffect(() => {
    interneRef.current.meteo = meteo;
    if (carte && meteo) signalerVue(carte, interneRef.current);
  }, [carte, meteo]);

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
      {zones && grille && grille.points.length > 0 && <LegendeNuages />}
      {avecPanneau && (
        <Panneau titre={titrePanneau} resume={resumePanneau ?? (meteo ? resumeMeteo(donneesMeteo) : null)} ouvrirSur={ouvrirPanneau}>
          {panneau}
          {meteo && <PanneauMeteo meteo={donneesMeteo} />}
        </Panneau>
      )}
    </div>
  );
}
