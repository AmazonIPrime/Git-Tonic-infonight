import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pointMeteo } from "@/test/meteo-carte";
import CarteMaplibre from "./carte-maplibre";
import { SOURCES } from "./couches-gl";
import { STYLE_CLAIR, STYLE_SOMBRE } from "./style";

/** jsdom n'a pas WebGL : faux moteur qui enregistre les appels et rend les marqueurs dans le DOM. */
const factice = vi.hoisted(() => {
  type Rappel = (e: Record<string, unknown>) => void;
  type Source = { data: unknown; setData: (d: unknown) => void };

  class FausseCarte {
    static readonly instances: FausseCarte[] = [];
    readonly gestionnaires = new Map<string, Rappel[]>();
    readonly sources = new Map<string, Source>();
    readonly couches: { id: string; avant?: string }[] = [];
    readonly controles: { controle: unknown; position: string }[] = [];
    readonly styles: { style: unknown; options?: unknown }[] = [];
    readonly touchZoomRotate = { disableRotation: vi.fn() };
    readonly keyboard = { disableRotation: vi.fn() };
    readonly easeTo = vi.fn();
    readonly flyTo = vi.fn();
    readonly fitBounds = vi.fn();
    readonly setPadding = vi.fn();
    readonly resize = vi.fn();
    readonly remove = vi.fn();
    readonly zoomIn = vi.fn();
    readonly zoomOut = vi.fn();
    readonly queryRenderedFeatures = vi.fn((): { properties: Record<string, unknown> }[] => []);
    vue = { nord: -24, sud: -25.5, est: 16, ouest: 14.5 };

    constructor(readonly options: { container: HTMLElement; style: unknown } & Record<string, unknown>) {
      FausseCarte.instances.push(this);
    }
    on(type: string, rappel: Rappel) {
      this.gestionnaires.set(type, [...(this.gestionnaires.get(type) ?? []), rappel]);
      return this;
    }
    emettre(type: string, e: Record<string, unknown> = {}) {
      for (const r of this.gestionnaires.get(type) ?? []) r(e);
    }
    addSource(id: string, spec: { data: unknown }) {
      const source: Source = { data: spec.data, setData: vi.fn((d: unknown) => (source.data = d)) };
      this.sources.set(id, source);
    }
    getSource(id: string) {
      return this.sources.get(id);
    }
    addLayer(couche: { id: string }, avant?: string) {
      this.couches.push({ id: couche.id, avant });
    }
    getLayer(id: string) {
      return this.couches.find((c) => c.id === id);
    }
    getStyle() {
      return { layers: [{ id: "eau", type: "fill" }, { id: "noms-villes", type: "symbol" }] };
    }
    setStyle(style: unknown, options?: unknown) {
      this.styles.push({ style, options });
      this.sources.clear();
      this.couches.length = 0;
    }
    addControl(controle: unknown, position: string) {
      this.controles.push({ controle, position });
    }
    getContainer() {
      return this.options.container;
    }
    getZoom() {
      return 6;
    }
    getBounds() {
      const v = this.vue;
      return { getNorth: () => v.nord, getSouth: () => v.sud, getEast: () => v.est, getWest: () => v.ouest };
    }
  }

  class FauxMarqueur {
    position: [number, number] = [0, 0];
    constructor(readonly options: { element: HTMLElement; anchor: string }) {}
    setLngLat(p: [number, number]) {
      this.position = p;
      return this;
    }
    addTo(carte: FausseCarte) {
      carte.getContainer().appendChild(this.options.element);
      return this;
    }
    remove() {
      this.options.element.remove();
    }
  }

  class FausseMention {
    constructor(readonly options?: unknown) {}
  }

  return { FausseCarte, FauxMarqueur, FausseMention, setWorkerUrl: vi.fn() };
});

vi.mock("maplibre-gl", () => ({
  Map: factice.FausseCarte,
  Marker: factice.FauxMarqueur,
  AttributionControl: factice.FausseMention,
  setWorkerUrl: factice.setWorkerUrl,
}));

type FausseCarte = InstanceType<typeof factice.FausseCarte>;
const derniere = (): FausseCarte => factice.FausseCarte.instances.at(-1) as FausseCarte;
const donnee = (id: string) => derniere().getSource(id)?.data as { features: { properties: Record<string, unknown>; geometry: unknown }[] };
const charger = () => act(() => derniere().emettre("style.load"));

const a = { lat: -24.7, lon: 15.3 };
const b = { lat: -24.8, lon: 15.4 };

beforeEach(() => {
  factice.FausseCarte.instances.length = 0;
});
afterEach(() => {
  document.documentElement.classList.remove("sombre");
  vi.unstubAllGlobals();
});

describe("création de la carte", () => {
  it("crée une seule carte bornée au monde, sans rotation, avec des mentions compactes sans préfixe", () => {
    const { rerender, unmount } = render(<CarteMaplibre />);
    expect(factice.FausseCarte.instances).toHaveLength(1);
    const carte = derniere();
    expect(carte.options).toMatchObject({
      style: STYLE_CLAIR,
      center: [15.3, -24.75],
      zoom: 6,
      renderWorldCopies: false,
      attributionControl: false,
      dragRotate: false,
      maxBounds: [
        [-180, -85],
        [180, 85],
      ],
    });
    expect(carte.touchZoomRotate.disableRotation).toHaveBeenCalled();
    expect(carte.controles).toHaveLength(1);
    expect(carte.controles[0].position).toBe("bottom-left");
    expect((carte.controles[0].controle as InstanceType<typeof factice.FausseMention>).options).toEqual({ compact: true });
    expect(String(factice.setWorkerUrl.mock.calls[0][0])).toMatch(/maplibre-gl-worker\.mjs$/);
    rerender(<CarteMaplibre />);
    expect(factice.FausseCarte.instances).toHaveLength(1);
    unmount();
    expect(carte.remove).toHaveBeenCalled();
  });

  it("pose les couches de l'appli au chargement du style, zones de chaleur sous les noms du fond", () => {
    render(<CarteMaplibre />);
    charger();
    const carte = derniere();
    expect(new Set(carte.sources.keys())).toEqual(new Set(Object.values(SOURCES)));
    expect(carte.couches.find((c) => c.id === "appli-meteo-zones")?.avant).toBe("noms-villes");
    expect(carte.couches.find((c) => c.id === "appli-position")?.avant).toBeUndefined();
    // Un second chargement ne double rien.
    charger();
    expect(carte.couches.filter((c) => c.id === "appli-position")).toHaveLength(1);
  });

  it("démarre en sombre et suit la bascule du thème en gardant les données", async () => {
    document.documentElement.classList.add("sombre");
    render(<CarteMaplibre points={[a, b]} />);
    const carte = derniere();
    expect(carte.options.style).toBe(STYLE_SOMBRE);
    charger();
    await act(async () => {
      document.documentElement.classList.remove("sombre");
      await Promise.resolve();
    });
    expect(carte.styles).toEqual([{ style: STYLE_CLAIR, options: { diff: false } }]);
    expect(carte.sources.size).toBe(0);
    charger();
    expect(donnee(SOURCES.trajet).features).toHaveLength(1);
  });
});

describe("données sur la carte", () => {
  it("envoie chaque donnée à sa source par setData, seulement quand elle change", () => {
    const points = [a, b];
    const traces = [{ id: 1, points: [a, b] }];
    const { rerender } = render(<CarteMaplibre points={points} traces={traces} />);
    charger();
    const source = derniere().getSource(SOURCES.trajet);
    expect(donnee(SOURCES.trajetPoints).features).toHaveLength(2);
    expect(donnee(SOURCES.traces).features).toHaveLength(1);
    rerender(<CarteMaplibre points={points} traces={traces} />);
    expect(source?.setData).not.toHaveBeenCalled();
    rerender(<CarteMaplibre points={[a, b, a]} traces={traces} itineraire={[b, a]} />);
    expect(source?.setData).toHaveBeenCalledTimes(1);
    expect(donnee(SOURCES.trajetPoints).features).toHaveLength(3);
    expect(donnee(SOURCES.itineraire).features).toHaveLength(1);
  });

  it("affiche la position, son cercle de précision et la suit tant que le suivi est actif", () => {
    const surSuivi = vi.fn();
    const { rerender } = render(<CarteMaplibre position={a} precisionM={30} suivre surSuivi={surSuivi} />);
    charger();
    const carte = derniere();
    expect(donnee(SOURCES.position).features).toHaveLength(1);
    expect(donnee(SOURCES.precision).features[0].geometry).toMatchObject({ type: "Polygon" });
    // Premier relevé suivi : la carte passe à l'échelle de la marche ; les suivants ne touchent plus au zoom.
    expect(carte.easeTo).toHaveBeenCalledWith({ center: [15.3, -24.7], zoom: 14, duration: 600 });
    rerender(<CarteMaplibre position={b} precisionM={30} suivre surSuivi={surSuivi} />);
    expect(carte.easeTo).toHaveBeenLastCalledWith({ center: [15.4, -24.8], zoom: 6, duration: 600 });
    // Un déplacement programmé ne coupe pas le suivi ; un glisser du doigt, si.
    act(() => carte.emettre("dragstart", {}));
    expect(surSuivi).not.toHaveBeenCalled();
    act(() => carte.emettre("dragstart", { originalEvent: new Event("touchstart") }));
    expect(surSuivi).toHaveBeenCalledWith(false);
    rerender(<CarteMaplibre position={a} surSuivi={surSuivi} />);
    expect(carte.easeTo).toHaveBeenCalledTimes(2);
    rerender(<CarteMaplibre position={b} suivre surSuivi={surSuivi} />);
    expect(carte.easeTo).toHaveBeenLastCalledWith({ center: [15.4, -24.8], zoom: 14, duration: 600 });
  });

  it("recentre et cadre une fois par changement de valeur", () => {
    const { rerender } = render(<CarteMaplibre centrerSur={a} cadrer={[a, b]} />);
    const carte = derniere();
    rerender(<CarteMaplibre centrerSur={{ ...a }} cadrer={[{ ...a }, { ...b }]} />);
    expect(carte.flyTo).toHaveBeenCalledTimes(1);
    expect(carte.flyTo).toHaveBeenCalledWith({ center: [15.3, -24.7], zoom: 13, animate: true });
    expect(carte.fitBounds).toHaveBeenCalledTimes(1);
    expect(carte.fitBounds.mock.calls[0][0]).toEqual([
      [15.3, -24.8],
      [15.4, -24.7],
    ]);
    expect(carte.fitBounds.mock.calls[0][1]).toMatchObject({ maxZoom: 15 });
    rerender(<CarteMaplibre centrerSur={b} cadrer={[]} />);
    expect(carte.flyTo).toHaveBeenCalledTimes(2);
    expect(carte.fitBounds).toHaveBeenCalledTimes(1);
  });

  it("montre les lieux par forme et libellé, et les pastilles de départ et d'arrivée", () => {
    const camp = { id: 1, nom: "Camp de base", type: "camp" as const, lat: -24.69, lon: 15.29 };
    const piste = { id: 2, nom: "Piste nord", type: "helisurface" as const, lat: -24.65, lon: 15.25 };
    const { rerender } = render(<CarteMaplibre lieux={[camp, piste]} depart={a} arrivee={b} />);
    expect(screen.getByText("Camp de base").parentElement).toHaveTextContent("Camp · Camp de base");
    expect(screen.getByText("Piste nord").parentElement).toHaveTextContent("Hélisurface · Piste nord");
    expect(screen.getByRole("img", { name: "Départ" })).toHaveTextContent("A");
    expect(screen.getByRole("img", { name: "Arrivée" })).toHaveTextContent("B");
    const elementCamp = screen.getByText("Camp de base");
    // Toucher un marqueur ne remonte pas jusqu'à la carte.
    const surConteneur = vi.fn();
    derniere().getContainer().addEventListener("click", surConteneur);
    fireEvent.click(elementCamp);
    fireEvent.click(screen.getByRole("img", { name: "Départ" }));
    expect(surConteneur).not.toHaveBeenCalled();
    rerender(<CarteMaplibre lieux={[camp, { ...piste, nom: "Piste sud" }]} depart={b} />);
    expect(screen.getByText("Camp de base")).toBe(elementCamp);
    expect(screen.queryByText("Piste nord")).toBeNull();
    expect(screen.getByText("Piste sud")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Arrivée" })).toBeNull();
    rerender(<CarteMaplibre lieux={[{ id: 3, nom: "Puits", type: "repere", lat: -24.6, lon: 15.2 }]} />);
    expect(screen.queryByText("Camp de base")).toBeNull();
    expect(screen.getByText("Puits").parentElement).toHaveTextContent("Repère · Puits");
    expect(screen.queryByRole("img", { name: "Départ" })).toBeNull();
  });

  it("donne le point touché à la page", () => {
    const surClic = vi.fn();
    render(<CarteMaplibre surClic={surClic} />);
    act(() => derniere().emettre("click", { point: { x: 1, y: 2 }, lngLat: { lat: -24.7, lng: 15.3 } }));
    expect(surClic).toHaveBeenCalledWith({ lat: -24.7, lon: 15.3 });
    expect(derniere().queryRenderedFeatures).not.toHaveBeenCalled();
  });
});

describe("météo en direct", () => {
  const grille = {
    pas: 0.5,
    manquants: 0,
    enDirect: true,
    points: [pointMeteo(-24.75, 15.25, { temperature: 44, ressenti: 42 }), pointMeteo(-24.75, 15.75, { temperature: 22, ressenti: 21 })],
  };

  it("dessine les mailles en couches GL et montre le détail de la maille touchée, sans ajouter de point", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(grille));
    vi.stubGlobal("fetch", appel);
    const surClic = vi.fn();
    render(<CarteMaplibre meteo surClic={surClic} panneau={<p>Outils du trajet</p>} />);
    charger();
    await waitFor(() => expect(donnee(SOURCES.meteoEtiquettes).features).toHaveLength(2));
    expect(String(appel.mock.calls[0][0])).toMatch(/^\/api\/meteo\/carte\?nord=-24\.0000/);
    expect(donnee(SOURCES.meteoEtiquettes).features[0].properties.texte).toBe("44°");
    expect(donnee(SOURCES.meteoZones).features).toHaveLength(1);
    // Feuille fermée en une ligne : le résumé suffit, on l'ouvre pour le détail.
    const entete = screen.getByRole("button", { name: /Ouvrir/ });
    expect(entete).toHaveTextContent("Jusqu'à 44 °C · 1 point chaud");
    fireEvent.click(entete);
    expect(screen.getByRole("alert")).toHaveTextContent("1 zone en danger de chaleur");
    expect(screen.getByText("Outils du trajet")).toBeInTheDocument();
    const carte = derniere();
    carte.queryRenderedFeatures.mockReturnValueOnce([{ properties: { i: 0 } }]);
    act(() => carte.emettre("click", { point: { x: 1, y: 2 }, lngLat: { lat: -24.75, lng: 15.25 } }));
    expect(screen.getByLabelText("Détail de la maille")).toHaveTextContent("Température44 °C");
    expect(surClic).not.toHaveBeenCalled();
  });

  it("ne redemande la météo que si la vue a assez changé", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(grille));
    vi.stubGlobal("fetch", appel);
    render(<CarteMaplibre meteo />);
    await waitFor(() => expect(appel).toHaveBeenCalledTimes(1));
    const carte = derniere();
    carte.vue = { ...carte.vue, est: 16.05, ouest: 14.55 };
    act(() => carte.emettre("moveend"));
    await new Promise((r) => setTimeout(r, 600));
    expect(appel).toHaveBeenCalledTimes(1);
    carte.vue = { nord: -20, sud: -21, est: 12, ouest: 11 };
    act(() => carte.emettre("moveend"));
    await waitFor(() => expect(appel).toHaveBeenCalledTimes(2));
  });

  it("change de couche, de zones et de fond par le menu des couches", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(grille)));
    render(<CarteMaplibre meteo />);
    charger();
    await waitFor(() => expect(donnee(SOURCES.meteoEtiquettes).features).toHaveLength(2));
    fireEvent.click(screen.getByRole("button", { name: "Couches de la carte" }));
    fireEvent.click(screen.getByRole("button", { name: "Vent" }));
    expect(donnee(SOURCES.meteoEtiquettes).features[0].properties.texte).toBe("↑ 15 km/h");
    fireEvent.click(screen.getByRole("checkbox", { name: "Zones de chaleur" }));
    expect(donnee(SOURCES.meteoZones).features).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Satellite" }));
    expect(JSON.stringify(derniere().styles[0].style)).toContain("World_Imagery");
    fireEvent.click(screen.getByRole("button", { name: "Couches de la carte" }));
    expect(screen.queryByRole("button", { name: "Satellite" })).toBeNull();
  });
});

describe("contrôles et marges", () => {
  it("en mode complet, zoome, passe en plein écran et relève la position", () => {
    const localiser = vi.fn();
    render(<CarteMaplibre surLocaliser={localiser} />);
    const carte = derniere();
    fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    fireEvent.click(screen.getByRole("button", { name: "Dézoomer" }));
    expect(carte.zoomIn).toHaveBeenCalled();
    expect(carte.zoomOut).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Plein écran" }));
    expect(screen.getByRole("button", { name: "Quitter le plein écran" })).toHaveAttribute("aria-pressed", "true");
    expect(carte.resize).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "Me localiser" }));
    expect(localiser).toHaveBeenCalled();
  });

  it("en mode mobile, garde seulement couches et suivi, au-dessus de la réserve demandée", () => {
    const surSuivi = vi.fn();
    const localiser = vi.fn();
    const { container, rerender } = render(<CarteMaplibre controles="mobiles" decalageBas="6rem" surSuivi={surSuivi} surLocaliser={localiser} />);
    expect(screen.queryByRole("button", { name: "Zoomer" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Plein écran/ })).toBeNull();
    expect((container.firstChild as HTMLElement).style.getPropertyValue("--decalage-bas")).toBe("6rem");
    expect(derniere().setPadding).toHaveBeenLastCalledWith({ top: 0, right: 0, left: 0, bottom: 96 });
    const suivi = screen.getByRole("button", { name: "Suivre ma position" });
    expect(suivi).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(suivi);
    expect(surSuivi).toHaveBeenCalledWith(true);
    expect(localiser).toHaveBeenCalledTimes(1);
    rerender(<CarteMaplibre controles="mobiles" decalageBas="6rem" surSuivi={surSuivi} surLocaliser={localiser} suivre />);
    fireEvent.click(screen.getByRole("button", { name: "Suivre ma position" }));
    expect(surSuivi).toHaveBeenLastCalledWith(false);
    expect(localiser).toHaveBeenCalledTimes(1);
  });

  it("réserve la feuille fermée sur téléphone, et rien sur grand écran", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("min-width") }));
    const { container } = render(<CarteMaplibre panneau={<p>Raccourcis</p>} titrePanneau="Autour de moi" />);
    expect(container.firstChild).toHaveClass("[--decalage-bas:4.5rem]");
    expect(derniere().setPadding).toHaveBeenLastCalledWith({ top: 0, right: 0, left: 0, bottom: 0 });
    // Grand écran : le panneau latéral est ouvert d'emblée.
    expect(screen.getByText("Raccourcis")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Autour de moi/ }));
    expect(screen.queryByText("Raccourcis")).toBeNull();
    act(() => {
      vi.stubGlobal("matchMedia", () => ({ matches: false }));
      window.dispatchEvent(new Event("resize"));
    });
    expect(derniere().setPadding).toHaveBeenLastCalledWith({ top: 0, right: 0, left: 0, bottom: 72 });
  });
});
