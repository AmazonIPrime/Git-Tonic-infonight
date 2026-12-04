/**
 * Marqueurs DOM : les lieux (une poignée) et les pastilles A et B. Ils gardent leur forme et leur libellé
 * en texte réel, et survivent aux changements de style. Les mailles météo, nombreuses, restent en couches GL.
 */
import type { Map as CarteGl, Marker } from "maplibre-gl";
import { elementPastilleEtape } from "@/components/etapes/pastille";
import type { Lieu } from "@/lib/data/trajet";
import type { PointGps } from "@/lib/domain/trajet";
import type { EtapeCarte } from "./types";

/** Anneau clair et ombre : le marqueur se détache du plan comme du satellite. */
const SOCLE = "grid size-[26px] place-items-center border-2 border-[#FFFDF8] text-white shadow-[0_1px_4px_rgb(22_21_15/0.45)]";
/** Maison et non tente : un triangle se lirait comme le panneau « attention ». */
const MAISON =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11 12 4l8 7v9h-5v-5.5h-6V20H4Z"/></svg>';

/**
 * Un type de lieu se reconnaît à sa FORME et à son nom dans l'étiquette, la teinte n'est qu'un appoint :
 * camp rond vert marqué d'une maison, hélisurface carrée à l'encre marquée H, repère en losange terre.
 */
export const LIEUX: Record<Lieu["type"], { nom: string; classe: string; contenu: string }> = {
  camp: { nom: "Camp", classe: `${SOCLE} rounded-full bg-[#38552A]`, contenu: MAISON },
  helisurface: { nom: "Hélisurface", classe: `${SOCLE} rounded-md bg-[#16150F] text-[15px] leading-none font-bold`, contenu: "H" },
  repere: { nom: "Repère", classe: `${SOCLE} size-[22px] rotate-45 rounded-[4px] bg-[#7B5B3A]`, contenu: '<span class="size-1.5 rounded-full bg-white"></span>' },
};

const ETIQUETTE =
  "marqueur-etiquette pointer-events-none absolute left-full top-1/2 ml-1.5 -translate-y-1/2 whitespace-nowrap rounded-md border border-ligne bg-surface px-2 py-0.5 text-sm font-medium text-encre shadow-sm";

/** Toucher un marqueur ne touche pas la carte dessous (pas de point de trajet ajouté par mégarde). */
function isoler(element: HTMLElement): HTMLElement {
  element.addEventListener("click", (e) => e.stopPropagation());
  return element;
}

function span(classe: string, texte?: string): HTMLSpanElement {
  const s = document.createElement("span");
  s.className = classe;
  if (texte !== undefined) s.textContent = texte;
  return s;
}

/** Élément d'un lieu : forme (contenu constant) et étiquette « Type · nom » (le nom, saisi, passe en texte). */
export function elementLieu(lieu: Lieu): HTMLElement {
  const type = LIEUX[lieu.type];
  const racine = span("relative block size-[26px]");
  const forme = span(type.classe);
  forme.innerHTML = type.contenu;
  const etiquette = span(ETIQUETTE);
  etiquette.append(span("text-encre-2", `${type.nom} · `), span("font-semibold", lieu.nom));
  racine.append(forme, etiquette);
  return isoler(racine);
}

/** Pastille A (départ) ou B (arrivée), ronde, à l'accent, lettre lisible. */
export function elementEtape(lettre: "A" | "B"): HTMLElement {
  const p = span(
    "grid size-8 place-items-center rounded-full border-2 border-white bg-accent-700 text-base font-bold leading-none text-white shadow-[0_1px_4px_rgb(11_12_15/0.45)]",
    lettre,
  );
  p.setAttribute("role", "img");
  p.setAttribute("aria-label", lettre === "A" ? "Départ" : "Arrivée");
  return isoler(p);
}

type FabriqueMarqueur = (element: HTMLElement) => Marker;
type Place = { marqueur: Marker; cle: string };

const cleLieu = (l: Lieu) => `${l.type}|${l.nom}|${l.lat}|${l.lon}`;

/** Met les marqueurs des lieux à jour sur place : seuls les lieux ajoutés, modifiés ou retirés bougent. */
export function synchroniserLieux(carte: CarteGl, lieux: readonly Lieu[], places: Map<number, Place>, fabrique: FabriqueMarqueur): void {
  const vus = new Set<number>();
  for (const lieu of lieux) {
    vus.add(lieu.id);
    const cle = cleLieu(lieu);
    const place = places.get(lieu.id);
    if (place?.cle === cle) continue;
    place?.marqueur.remove();
    const marqueur = fabrique(elementLieu(lieu)).setLngLat([lieu.lon, lieu.lat]).addTo(carte);
    places.set(lieu.id, { marqueur, cle });
  }
  for (const [id, place] of places) {
    if (vus.has(id)) continue;
    place.marqueur.remove();
    places.delete(id);
  }
}

/** Place, déplace ou retire une pastille d'étape. Renvoie le marqueur affiché (ou null). */
export function placerEtape(
  carte: CarteGl,
  actuel: Marker | null,
  point: PointGps | null | undefined,
  lettre: "A" | "B",
  fabrique: FabriqueMarqueur,
): Marker | null {
  if (!point) {
    actuel?.remove();
    return null;
  }
  if (actuel) return actuel.setLngLat([point.lon, point.lat]);
  return fabrique(elementEtape(lettre)).setLngLat([point.lon, point.lat]).addTo(carte);
}

/** Pastilles d'étapes affichées et la liste qu'elles montrent. */
export type PlacesEtapes = { cle: string; marqueurs: Marker[] };
export const AUCUNE_PLACE_ETAPE: PlacesEtapes = { cle: "", marqueurs: [] };

/**
 * Pastilles numérotées des étapes (8 au plus) : refaites d'un bloc quand la liste change (ordre, ajout, retrait),
 * rien ne bouge sinon. Renvoie les pastilles affichées.
 */
export function synchroniserEtapes(carte: CarteGl, etapes: readonly EtapeCarte[], actuel: PlacesEtapes, fabrique: FabriqueMarqueur): PlacesEtapes {
  const cle = etapes.map((e) => `${e.lat},${e.lon},${e.nom}`).join("|");
  if (cle === actuel.cle) return actuel;
  for (const m of actuel.marqueurs) m.remove();
  return { cle, marqueurs: etapes.map((e, i) => fabrique(elementPastilleEtape(i + 1, e.nom)).setLngLat([e.lon, e.lat]).addTo(carte)) };
}

/** Contenu de la bulle d'une maille météo touchée : titre puis lignes libellé / valeur (texte réel, jamais de HTML injecté). */
export function elementBulleMeteo(titre: string, lignes: readonly { libelle: string; valeur: string }[]): HTMLElement {
  const racine = document.createElement("div");
  racine.className = "bulle-meteo";
  const t = document.createElement("p");
  t.className = "bulle-meteo-titre";
  t.textContent = titre;
  const dl = document.createElement("dl");
  for (const l of lignes) {
    const dt = document.createElement("dt");
    dt.textContent = l.libelle;
    const dd = document.createElement("dd");
    dd.textContent = l.valeur;
    dl.append(dt, dd);
  }
  racine.append(t, dl);
  return racine;
}
