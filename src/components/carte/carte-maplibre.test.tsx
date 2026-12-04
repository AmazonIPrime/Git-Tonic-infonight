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
    readonly couches: { id: string; avant?: string; paint?: Record<string, unknown> }[] = [];
    readonly controles: { controle: unknown; position: string }[] = [];
    readonly styles: { style: unknown; options?: unknown }[] = [];
    readonly touchZoomRotate = { disableRotation: vi.fn() };
    readonly keyboard = { disableRotation: vi.fn() };
    readonly easeTo = vi.fn();
    readonly jumpTo = vi.fn();
    readonly flyTo = vi.fn();
    readonly fitBounds = vi.fn();
    readonly setPadding = vi.fn();
    readonly resize = vi.fn();
    readonly remove = vi.fn();
    readonly zoomIn = vi.fn();
    readonly zoomOut = vi.fn();
    readonly queryRenderedFeatures = vi.fn((_point?: unknown, _options?: unknown): unknown[] => []);
    readonly setPaintProperty = vi.fn();
    /** Projection simple pour les tests : 200 px par degré à partir du coin (14,5 E ; 24 S). */
    readonly project = vi.fn(([lon, lat]: [number, number]) => ({ x: (lon - 14.5) * 200, y: (-24 - lat) * 200 }));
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
    addLayer(couche: { id: string; paint?: Record<string, unknown> }, avant?: string) {
      this.couches.push({ id: couche.id, avant, paint: couche.paint });
    }
    getLayer(id: string) {
      return this.couches.find((c) => c.id === id);
    }
    getStyle() {
      return {
        layers: [
          { id: "fond", type: "background" },
          { id: "water", type: "fill", source: "openmaptiles", "source-layer": "water", filter: ["!=", ["get", "brunnel"], "tunnel"], paint: { "fill-color": "#9ebdff" } },
          { id: "landcover_sand", type: "fill", source: "openmaptiles", "source-layer": "landcover", paint: { "fill-color": "#f7efc3" } },
          { id: "noms-villes", type: "symbol" },
        ],
      };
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
    getBearing() {
      return 30;
    }
    getPadding() {
      return { top: 0, right: 0, left: 0, bottom: 72 };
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

  /** Bulle : son contenu est posé dans le conteneur de la carte pour être lu par les tests. */
  class FausseBulle {
    static readonly instances: FausseBulle[] = [];
    position: [number, number] = [0, 0];
    contenu: HTMLElement | null = null;
    readonly remove = vi.fn(() => this.contenu?.remove());
    constructor(readonly options: unknown) {
      FausseBulle.instances.push(this);
    }
    setLngLat(p: [number, number]) {
      this.position = p;
      return this;
    }
    setDOMContent(e: HTMLElement) {
      this.contenu?.remove();
      this.contenu = e;
      return this;
    }
    addTo(carte: FausseCarte) {
      if (this.contenu) carte.getContainer().appendChild(this.contenu);
      return this;
    }
  }

  return { FausseCarte, FauxMarqueur, FausseMention, FausseBulle, setWorkerUrl: vi.fn() };
});

vi.mock("maplibre-gl", () => ({
  Map: factice.FausseCarte,
  Marker: factice.FauxMarqueur,
  AttributionControl: factice.FausseMention,
  Popup: factice.FausseBulle,
  setWorkerUrl: factice.setWorkerUrl,
}));

type FausseCarte = InstanceType<typeof factice.FausseCarte>;
const derniere = (): FausseCarte => factice.FausseCarte.instances.at(-1) as FausseCarte;
const donnee = (id: string) => derniere().getSource(id)?.data as { features: { properties: Record<string, unknown>; geometry: unknown }[] };
const charger = () => act(() => derniere().emettre("style.load"));
/** Zones de chaleur affichées : celles du jeu le plus récemment rempli (fondu croisé entre deux sources). */
function zonesAffichees() {
  const ordre = (id: string) => (derniere().getSource(id)?.setData as ReturnType<typeof vi.fn> | undefined)?.mock.invocationCallOrder.at(-1) ?? -1;
  const actif = ordre(SOURCES.meteoZonesA) > ordre(SOURCES.meteoZonesB) ? SOURCES.meteoZonesA : SOURCES.meteoZonesB;
  return donnee(actif).features;
}
/** Carte immobile, à la taille d'un téléphone : classement des mailles à l'écran. */
function reposer() {
  const conteneur = derniere().getContainer();
  Object.defineProperty(conteneur, "clientWidth", { value: 390, configurable: true });
  Object.defineProperty(conteneur, "clientHeight", { value: 844, configurable: true });
  act(() => derniere().emettre("idle"));
}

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
    expect(carte.couches.find((c) => c.id === "appli-meteo-zones-a")?.avant).toBe("noms-villes");
    expect(carte.couches.find((c) => c.id === "appli-position")?.avant).toBeUndefined();
    // Le masque d'eau suit les zones (au-dessus d'elles), même si le sable du fond est au-dessus de l'eau.
    const ids = carte.couches.map((c) => c.id);
    expect(ids.indexOf("appli-eau")).toBe(ids.indexOf("appli-meteo-zones-b-bord") + 1);
    expect(carte.couches.find((c) => c.id === "appli-eau")?.avant).toBe("noms-villes");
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
    // La marge basse est posée avant : setPadding (un jumpTo) couperait le recentrage.
    expect(carte.setPadding.mock.invocationCallOrder[0]).toBeLessThan(carte.easeTo.mock.invocationCallOrder[0]);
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

  it("numérote les étapes à l'encre, dans l'ordre, et ne les refait que si la liste change", () => {
    const puits = { lat: -24.75, lon: 15.35, nom: "Puits" };
    const col = { lat: -24.78, lon: 15.38, nom: "Col" };
    const { rerender, unmount } = render(<CarteMaplibre etapes={[puits, col]} />);
    const premiere = screen.getByRole("img", { name: "Étape 1 : Puits" });
    expect(premiere).toHaveTextContent("1");
    expect(premiere).not.toHaveClass("bg-accent-700");
    expect(screen.getByRole("img", { name: "Étape 2 : Col" })).toHaveTextContent("2");
    rerender(<CarteMaplibre etapes={[{ ...puits }, { ...col }]} />);
    expect(screen.getByRole("img", { name: "Étape 1 : Puits" })).toBe(premiere);
    rerender(<CarteMaplibre etapes={[col, puits]} />);
    expect(screen.getByRole("img", { name: "Étape 1 : Col" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Étape 2 : Puits" })).toBeInTheDocument();
    rerender(<CarteMaplibre etapes={[]} />);
    expect(screen.queryByRole("img", { name: /Étape/ })).toBeNull();
    unmount();
  });

  it("donne le point touché à la page", () => {
    const surClic = vi.fn();
    render(<CarteMaplibre surClic={surClic} />);
    act(() => derniere().emettre("click", { point: { x: 1, y: 2 }, lngLat: { lat: -24.7, lng: 15.3 } }));
    expect(surClic).toHaveBeenCalledWith({ lat: -24.7, lon: 15.3 });
    expect(factice.FausseBulle.instances).toHaveLength(0);
  });
});

describe("météo en direct", () => {
  const grille = {
    pas: 0.5,
    manquants: 0,
    enDirect: true,
    points: [pointMeteo(-24.75, 15.25, { temperature: 44, ressenti: 42 }), pointMeteo(-24.75, 15.75, { temperature: 22, ressenti: 21 })],
  };

  it("dessine des formes de chaleur, étiquette seulement les mailles classées terre et montre la bulle d'une maille", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(grille));
    vi.stubGlobal("fetch", appel);
    render(<CarteMaplibre meteo panneau={<p>Outils du trajet</p>} />);
    charger();
    // Zone demandée plus large que la vue (un quart de chaque côté).
    await waitFor(() => expect(appel).toHaveBeenCalledTimes(1));
    expect(String(appel.mock.calls[0][0])).toBe("/api/meteo/carte?nord=-23.6250&sud=-25.8750&est=16.3750&ouest=14.1250");
    await waitFor(() => expect(zonesAffichees()).not.toHaveLength(0));
    expect(zonesAffichees()[0].geometry).toMatchObject({ type: "MultiPolygon" });
    // Aucune étiquette avant de savoir où est l'eau ; ensuite, toutes les mailles sur la terre.
    expect(donnee(SOURCES.meteoEtiquettes).features).toHaveLength(0);
    reposer();
    expect(donnee(SOURCES.meteoEtiquettes).features.map((f) => f.properties.texte)).toEqual(["44°", "22°"]);
    expect(derniere().setPaintProperty).toHaveBeenCalledWith(expect.stringMatching(/^appli-meteo-zones-[ab]$/), "fill-opacity", 1);
    // Feuille fermée en une ligne : l'alerte en tête ; on l'ouvre pour les mesures.
    const entete = screen.getByRole("button", { name: /Ouvrir/ });
    expect(entete).toHaveTextContent(/1 point chaud \(danger\) · 44° max · rafales 25\skm\/h/);
    fireEvent.click(entete);
    expect(screen.getByText("Outils du trajet")).toBeInTheDocument();
    expect(screen.getByLabelText("Maxima de la zone visible")).toHaveTextContent(/Température max44\s°C/);
    // Toucher une maille : une seule bulle, avec ses valeurs.
    act(() => derniere().emettre("click", { point: { x: 1, y: 2 }, lngLat: { lat: -24.7, lng: 15.3 } }));
    expect(screen.getByText(/44\s°C · danger/)).toBeInTheDocument();
    act(() => derniere().emettre("click", { point: { x: 1, y: 2 }, lngLat: { lat: -24.8, lng: 15.7 } }));
    expect(screen.queryByText(/44\s°C · danger/)).toBeNull();
    expect(screen.getByText(/22\s°C · normal/)).toBeInTheDocument();
    expect(factice.FausseBulle.instances).toHaveLength(1);
    // Hors de la grille : la bulle se ferme.
    act(() => derniere().emettre("click", { point: { x: 1, y: 2 }, lngLat: { lat: -10, lng: 30 } }));
    expect(factice.FausseBulle.instances[0].remove).toHaveBeenCalled();
  });

  it("n'étiquette pas une maille sur l'eau, ni une maille cachée sous un bouton ou coupée par le bord", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(grille)));
    render(<CarteMaplibre meteo />);
    charger();
    await waitFor(() => expect(zonesAffichees()).not.toHaveLength(0));
    // La maille de l'ouest (x = 150) est sur l'eau.
    derniere().queryRenderedFeatures.mockImplementation((point) => ((point as number[])[0] < 200 ? [{}] : []));
    reposer();
    expect(donnee(SOURCES.meteoEtiquettes).features.map((f) => f.properties.texte)).toEqual(["22°"]);
    // Pas de bulle sur l'eau.
    act(() => derniere().emettre("click", { point: { x: 1, y: 2 }, lngLat: { lat: -24.7, lng: 15.3 } }));
    expect(screen.queryByText(/44\s°C/)).toBeNull();
    // Un obstacle posé sur la maille de l'est l'efface aussi.
    const obstacle = document.createElement("div");
    obstacle.dataset.obstacleCarte = "";
    obstacle.getBoundingClientRect = () => ({ left: 230, top: 130, right: 300, bottom: 170, width: 70, height: 40 }) as DOMRect;
    document.body.append(obstacle);
    reposer();
    expect(donnee(SOURCES.meteoEtiquettes).features).toHaveLength(0);
    obstacle.remove();
  });

  it("garde les zones en satellite, plus discrètes, et en retire les mailles sur l'eau", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(grille)));
    render(<CarteMaplibre meteo />);
    charger();
    await waitFor(() => expect(zonesAffichees()).not.toHaveLength(0));
    derniere().queryRenderedFeatures.mockReturnValue([{}]);
    reposer();
    fireEvent.click(screen.getByRole("button", { name: "Couches de la carte" }));
    fireEvent.click(screen.getByRole("button", { name: "Satellite" }));
    charger();
    const opacites = derniere()
      .couches.filter((c) => /^appli-meteo-zones-[ab]$/.test(c.id))
      .map((c) => c.paint?.["fill-opacity"]);
    expect(opacites).toContain(0.85);
    expect(opacites).toContain(0);
    // Toutes les mailles sont sur l'eau : plus aucune forme dans le jeu affiché (celui qui n'est pas masqué).
    const affiche = derniere().couches.find((c) => /^appli-meteo-zones-[ab]$/.test(c.id) && Number(c.paint?.["fill-opacity"]) > 0);
    expect(donnee(`appli-meteo-zones-${affiche?.id.slice(-1)}`).features).toHaveLength(0);
  });

  // Non-régression : sur la prod, la carte restait vide dès qu'aucune maille n'atteignait 27 °C (relevé frais, nuit, côte).
  it("colore la carte par défaut même par temps frais, avec sa légende, jusqu'à ce qu'on masque les zones", async () => {
    const frais = {
      pas: 0.5,
      manquants: 0,
      enDirect: true,
      points: [pointMeteo(-24.75, 15.25, { temperature: 15, ressenti: 12 }), pointMeteo(-24.75, 15.75, { temperature: 18, ressenti: 16 })],
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(frais)));
    render(<CarteMaplibre meteo />);
    charger();
    await waitFor(() => expect(zonesAffichees()).not.toHaveLength(0));
    expect(zonesAffichees().map((f) => f.properties.couleur)).toContain("rgba(156, 207, 119, 0.4)");
    expect(screen.getByRole("img", { name: /Couleurs des nuages de chaleur/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Couches de la carte" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Zones de chaleur" }));
    expect(zonesAffichees()).toHaveLength(0);
    expect(screen.queryByRole("img", { name: /Couleurs des nuages de chaleur/ })).toBeNull();
  });

  it("ne refait pas les formes quand seul le classement terre/eau change hors satellite (mise à jour fluide)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(grille)));
    render(<CarteMaplibre meteo />);
    charger();
    await waitFor(() => expect(zonesAffichees()).not.toHaveLength(0));
    const ecritures = () => (derniere().getSource(SOURCES.meteoZonesA)?.setData as ReturnType<typeof vi.fn>).mock.calls.length + (derniere().getSource(SOURCES.meteoZonesB)?.setData as ReturnType<typeof vi.fn>).mock.calls.length;
    const avant = ecritures();
    reposer();
    expect(ecritures()).toBe(avant);
  });

  it("redemande la météo en re-zoomant après « zone trop grande », même sans sortir de la zone demandée", async () => {
    const appel = vi
      .fn()
      .mockResolvedValueOnce(Response.json(grille))
      .mockResolvedValueOnce(Response.json({ erreur: "trop grande" }, { status: 422 }))
      .mockResolvedValue(Response.json(grille));
    vi.stubGlobal("fetch", appel);
    render(<CarteMaplibre meteo />);
    charger();
    await waitFor(() => expect(zonesAffichees()).not.toHaveLength(0));
    const carte = derniere();
    const vueInitiale = carte.vue;
    // Dézoom : zone trop grande, la grille est effacée.
    carte.vue = { nord: -5, sud: -45, est: 40, ouest: 0 };
    act(() => carte.emettre("moveend"));
    await waitFor(() => expect(appel).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(zonesAffichees()).toHaveLength(0));
    // Retour à la vue d'avant : elle est dans la zone trop grande déjà demandée, la météo doit quand même revenir.
    carte.vue = vueInitiale;
    act(() => carte.emettre("moveend"));
    await waitFor(() => expect(appel).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(zonesAffichees()).not.toHaveLength(0));
  });

  it("ne redemande la météo qu'en sortant de la zone demandée ou en changeant de zoom", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(grille));
    vi.stubGlobal("fetch", appel);
    render(<CarteMaplibre meteo />);
    await waitFor(() => expect(appel).toHaveBeenCalledTimes(1));
    const carte = derniere();
    carte.vue = { ...carte.vue, est: 16.3, ouest: 14.8 };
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
    await waitFor(() => expect(zonesAffichees()).not.toHaveLength(0));
    reposer();
    fireEvent.click(screen.getByRole("button", { name: "Couches de la carte" }));
    fireEvent.click(screen.getByRole("button", { name: "Vent" }));
    expect(donnee(SOURCES.meteoEtiquettes).features[0].properties.texte).toBe("↑ 15\u00A0km/h");
    fireEvent.click(screen.getByRole("checkbox", { name: "Zones de chaleur" }));
    expect(zonesAffichees()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Satellite" }));
    expect(JSON.stringify(derniere().styles[0].style)).toContain("World_Imagery");
    fireEvent.click(screen.getByRole("button", { name: "Couches de la carte" }));
    expect(screen.queryByRole("button", { name: "Satellite" })).toBeNull();
  });
});

describe("navigation", () => {
  function conteneurDe(hauteur: number) {
    Object.defineProperty(derniere().getContainer(), "clientHeight", { value: hauteur, configurable: true });
  }

  it("suit la position, tournée selon le cap et inclinée, sans suivi ordinaire ni cadrage", () => {
    const surSuivi = vi.fn();
    const proprietes = { controles: "mobiles" as const, decalageBas: "13rem", suivre: true, surSuivi, cadrer: [a, b] };
    const { rerender } = render(<CarteMaplibre {...proprietes} position={a} navigation={{ cap: 90 }} />);
    conteneurDe(800);
    rerender(<CarteMaplibre {...proprietes} position={b} navigation={{ cap: 90 }} />);
    const carte = derniere();
    expect(carte.fitBounds).not.toHaveBeenCalled();
    expect(carte.easeTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ center: [15.4, -24.8], bearing: 90, pitch: 50, zoom: 17, duration: 1000, padding: { top: 400, right: 0, left: 0, bottom: 208 } }),
    );
    // Le mouvement est régulier d'un relevé au suivant.
    const { easing } = carte.easeTo.mock.lastCall?.[0] as { easing: (t: number) => number };
    expect(easing(0.3)).toBeCloseTo(0.3, 10);
    // Aucun appel du suivi ordinaire (centre et zoom seulement).
    expect(carte.easeTo.mock.calls.every(([o]) => "bearing" in (o as object))).toBe(true);
    // Cap inconnu (boussole pas encore lue) : l'orientation actuelle est gardée.
    rerender(<CarteMaplibre {...proprietes} position={a} navigation={{ cap: null }} />);
    expect(carte.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ bearing: 30 }));
    // Un glisser coupe le suivi : la caméra ne bouge plus jusqu'au bouton de position.
    act(() => carte.emettre("dragstart", { originalEvent: new Event("touchstart") }));
    expect(surSuivi).toHaveBeenCalledWith(false);
    const appels = carte.easeTo.mock.calls.length;
    rerender(<CarteMaplibre {...proprietes} suivre={false} position={b} navigation={{ cap: 90 }} />);
    expect(carte.easeTo).toHaveBeenCalledTimes(appels);
  });

  it("mode immersif : le bearing suit le cap à chaque changement et le nord en haut le remet à 0", () => {
    const proprietes = { controles: "mobiles" as const, decalageBas: "13rem", suivre: true, position: a };
    const { rerender } = render(<CarteMaplibre {...proprietes} navigation={{ cap: 10 }} />);
    const carte = derniere();
    for (const cap of [10, 55, 200, 350, 0]) {
      rerender(<CarteMaplibre {...proprietes} navigation={{ cap }} />);
      expect(carte.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ bearing: cap, pitch: 50 }));
    }
    // Boussole touchée : la page envoie cap 0, la carte reste inclinée mais nord en haut.
    rerender(<CarteMaplibre {...proprietes} navigation={{ cap: 120 }} />);
    rerender(<CarteMaplibre {...proprietes} navigation={{ cap: 0 }} />);
    expect(carte.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ bearing: 0, pitch: 50 }));
  });

  it("mode immersif : zoom visé 17 même pendant l'approche, et pas plus près que 18", () => {
    const proprietes = { controles: "mobiles" as const, decalageBas: "13rem", suivre: true, position: a };
    const { rerender } = render(<CarteMaplibre {...proprietes} navigation={{ cap: 10 }} />);
    const carte = derniere();
    const lire = vi.spyOn(carte, "getZoom");
    // Carte encore à 14 (premier relevé) ou à mi-chemin (15,4) pendant l'approche : on vise toujours 17.
    for (const zoom of [14, 15.4, 16.9]) {
      lire.mockReturnValue(zoom);
      rerender(<CarteMaplibre {...proprietes} navigation={{ cap: zoom }} />);
      expect(carte.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ zoom: 17 }));
    }
    // Un pincement au-delà de 18 est ramené à 18 ; entre les deux, le choix de l'utilisateur est gardé.
    lire.mockReturnValue(19.2);
    rerender(<CarteMaplibre {...proprietes} navigation={{ cap: 1 }} />);
    expect(carte.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ zoom: 18 }));
    lire.mockReturnValue(17.6);
    rerender(<CarteMaplibre {...proprietes} navigation={{ cap: 2 }} />);
    expect(carte.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ zoom: 17.6 }));
  });

  it("hors itinéraire, cadre à plat la position et le point de retour sur la ligne, puis reprend le suivi", () => {
    const proprietes = { controles: "mobiles" as const, decalageBas: "13rem", suivre: true, position: a };
    const { rerender } = render(<CarteMaplibre {...proprietes} navigation={{ cap: 90 }} />);
    conteneurDe(800);
    rerender(<CarteMaplibre {...proprietes} navigation={{ cap: 90, retour: b }} />);
    const carte = derniere();
    expect(carte.fitBounds).toHaveBeenCalledTimes(1);
    expect(carte.fitBounds.mock.calls[0][0]).toEqual([
      [15.3, -24.8],
      [15.4, -24.7],
    ]);
    expect(carte.fitBounds.mock.calls[0][1]).toMatchObject({
      padding: { top: 240, right: 48, left: 48, bottom: 256 },
      absolutePadding: true,
      bearing: 90,
      pitch: 0,
      maxZoom: 17,
      linear: true,
    });
    const appels = carte.easeTo.mock.calls.length;
    rerender(<CarteMaplibre {...proprietes} navigation={{ cap: 90, retour: null }} />);
    expect(carte.easeTo).toHaveBeenCalledTimes(appels + 1);
    expect(carte.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ pitch: 50, bearing: 90 }));
  });

  it("respecte la réduction des animations, et remet la carte à plat, nord en haut, à la sortie", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") }));
    const { rerender } = render(<CarteMaplibre position={a} suivre navigation={{ cap: 10 }} decalageBas="13rem" />);
    const carte = derniere();
    expect(carte.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ duration: 0, bearing: 10 }));
    expect(carte.jumpTo).not.toHaveBeenCalled();
    rerender(<CarteMaplibre position={a} suivre />);
    expect(carte.jumpTo).toHaveBeenCalledWith({ bearing: 0, pitch: 0, padding: { top: 0, right: 0, left: 0, bottom: 72 } });
    // Le suivi ordinaire reprend après la remise à plat.
    expect(carte.jumpTo.mock.invocationCallOrder[0]).toBeLessThan(carte.easeTo.mock.invocationCallOrder.at(-1) ?? 0);
    expect(carte.easeTo).toHaveBeenLastCalledWith({ center: [15.3, -24.7], zoom: 14, duration: 0 });
  });

  it("ouvre la feuille dès l'ouverture quand la page le demande (trajet chargé), sur téléphone aussi", () => {
    const { rerender } = render(<CarteMaplibre panneau={<p>Démarrer</p>} titrePanneau="Itinéraire" ouvrirPanneau={0} />);
    expect(screen.getByText("Démarrer")).toBeInTheDocument();
    // Refermée à la main, elle se rouvre au calcul suivant (nouvelle valeur).
    fireEvent.click(screen.getByRole("button", { name: /Itinéraire/ }));
    expect(screen.queryByText("Démarrer")).toBeNull();
    rerender(<CarteMaplibre panneau={<p>Démarrer</p>} titrePanneau="Itinéraire" ouvrirPanneau={1} />);
    expect(screen.getByText("Démarrer")).toBeInTheDocument();
    rerender(<CarteMaplibre panneau={<p>Démarrer</p>} titrePanneau="Itinéraire" ouvrirPanneau={null} />);
    expect(screen.getByText("Démarrer")).toBeInTheDocument();
  });

  it("masque la feuille d'infos à la demande", () => {
    render(<CarteMaplibre meteo panneau={<p>Résumé</p>} titrePanneau="Itinéraire" masquerPanneau />);
    expect(screen.queryByRole("button", { name: /Itinéraire/ })).toBeNull();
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
    // Même marge : rien n'est reposé (le mouvement en cours n'est pas coupé).
    const appels = derniere().setPadding.mock.calls.length;
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(derniere().setPadding).toHaveBeenCalledTimes(appels);
  });
});
