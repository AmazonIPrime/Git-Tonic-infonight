import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProprietesCarte } from "@/components/carte/types";
import { creerEtape, lireEtapes, type Etape as EtapePassage } from "@/lib/domain/etapes";
import { EcranCarte, type ProprietesEcranCarte } from "./ecran";

/** La vraie carte (WebGL) ne tourne pas dans jsdom : une fausse carte garde ses dernières propriétés et rend la feuille. */
const carte = vi.hoisted(() => ({ props: null as ProprietesCarte | null }));
vi.mock("@/components/carte/carte", () => ({
  Carte: (p: ProprietesCarte) => {
    carte.props = p;
    return (
      <div data-testid="carte">
        <p>{p.titrePanneau}</p>
        <p>{p.resumePanneau}</p>
        {p.panneau}
      </div>
    );
  },
}));
const gps = vi.hoisted(() => ({
  etat: { position: null as { lat: number; lon: number } | null, precisionM: null as number | null, mesureeLe: null as Date | null, erreur: null as string | null, enCours: false },
  relancer: vi.fn(),
}));
vi.mock("@/components/carte/position", () => ({ useSuiviPosition: () => ({ ...gps.etat, relancer: gps.relancer }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/carte" }));
vi.mock("../trajet/actions", () => ({ enregistrer: vi.fn() }));

const ici = { lat: -24.7, lon: 15.3 };
const sossus = { lat: -24.73, lon: 15.29 };
const resume = { distanceM: 12_400, deniveleMonteeM: 120, deniveleDescenteM: 80, dureeH: 3.17, altitudesIncompletes: false };
const reponse = { itineraire: { mode: "pied", points: [ici, sossus], source: "Itinéraire à pied OSRM" }, resume };

function ecran(p: Partial<ProprietesEcranCarte> = {}) {
  return render(<EcranCarte lieux={[]} traces={[]} trajet={null} trajetInconnu={false} chercher={false} vers={null} {...p} />);
}
const props = () => carte.props as ProprietesCarte;

function etape(lat: number, lon: number, nom: string): EtapePassage {
  const r = creerEtape({ lat, lon, nom });
  if (!r.ok) throw new Error("étape de test invalide");
  return r.etape;
}
/** Nouveau relevé GPS réel (plus récent que le précédent), comme le téléphone en enverrait en marchant. */
let horloge = Date.UTC(2026, 11, 4, 8, 0);
function releve(position: { lat: number; lon: number }, precisionM = 8) {
  horloge += 5000;
  gps.etat = { ...gps.etat, position, precisionM, mesureeLe: new Date(horloge), erreur: null };
}

beforeEach(() => {
  gps.etat = { position: ici, precisionM: 12, mesureeLe: null, erreur: null, enCours: false };
  carte.props = null;
});
afterEach(() => vi.unstubAllGlobals());

describe("EcranCarte", () => {
  it("ouvre une carte mobile qui suit le GPS, sous la barre de l'appli, avec « Où aller ? » en haut", () => {
    const { container } = ecran();
    expect(props()).toMatchObject({ meteo: true, controles: "mobiles", suivre: true, position: ici, precisionM: 12, titrePanneau: "Autour de moi" });
    expect(props().surClic).toBeUndefined();
    // La barre (nom « explorateur » et menu) reste au-dessus : la carte commence sous elle, sans en-tête concurrent.
    expect(container.firstElementChild).toHaveClass("top-(--hauteur-barre)");
    expect(screen.queryByRole("link", { name: "Retour à l'accueil" })).toBeNull();
    expect(screen.queryByRole("button", { name: /menu/i })).toBeNull();
    expect(screen.getByRole("button", { name: /Où aller/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Itinéraire" })).toBeNull();
    // Un glisser coupe le suivi ; le bouton de position le relance.
    act(() => props().surSuivi?.(false));
    expect(props().suivre).toBe(false);
  });

  it("dit pourquoi le GPS manque, sans rien inventer, et propose de relancer", () => {
    gps.etat = { position: null, precisionM: null, mesureeLe: null, erreur: "Localisation refusée : autorise-la dans le navigateur.", enCours: false };
    ecran();
    expect(screen.getByText("Localisation refusée : autorise-la dans le navigateur.")).toBeInTheDocument();
    expect(props().position).toBeNull();
    expect(props().surLocaliser).toBe(gps.relancer);
  });

  it("calcule un itinéraire depuis ma position, le trace, le cadre et le résume dans la feuille", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(reponse));
    vi.stubGlobal("fetch", appel);
    ecran({ vers: sossus });
    expect(screen.getByRole("region", { name: "Itinéraire" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Point indiqué/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Calculer l'itinéraire" }));
    await waitFor(() => expect(props().itineraire).toEqual([ici, sossus]));
    expect(String(appel.mock.calls[0][0])).toBe("/api/geo/itineraire?de=-24.7%2C15.3&a=-24.73%2C15.29");
    expect(props()).toMatchObject({ depart: ici, arrivee: sossus, cadrer: [ici, sossus], suivre: false, titrePanneau: "Itinéraire", ouvrirPanneau: 1 });
    expect(props().resumePanneau).toBe("12,4 km · 3 h 10 de marche · à pied par sentier");
    expect(screen.queryByRole("region", { name: "Itinéraire" })).toBeNull();
    // Ni le départ (GPS) ni l'arrivée (point indiqué) n'ont de nom de lieu : le trajet porte sa date.
    expect((screen.getByLabelText("Nom du trajet") as HTMLInputElement).value).toMatch(/^Trajet du \d{1,2} \p{L}+$/u);
    fireEvent.click(screen.getByRole("button", { name: "Effacer l'itinéraire" }));
    expect(props().itineraire).toBeUndefined();
    expect(screen.getByRole("button", { name: /Où aller/ })).toBeInTheDocument();
  });

  it.each([
    [new Response("", { status: 400 }), "Départ ou arrivée invalide."],
    [Response.json({ erreur: "x" }, { status: 502 }), "Itinéraire indisponible pour le moment. Réessaie dans un instant."],
  ])("affiche l'erreur du serveur sans tracé", async (r, message) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(r));
    ecran({ vers: sossus });
    fireEvent.click(screen.getByRole("button", { name: "Calculer l'itinéraire" }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(props().itineraire).toBeUndefined();
  });

  it("prévient quand le réseau manque", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("réseau")));
    ecran({ vers: sossus });
    fireEvent.click(screen.getByRole("button", { name: "Calculer l'itinéraire" }));
    expect(await screen.findByText("Pas de réseau : itinéraire impossible à calculer.")).toBeInTheDocument();
  });

  it("choisit l'arrivée puis le départ en touchant la carte, et peut annuler", () => {
    ecran({ chercher: true });
    fireEvent.focus(screen.getByLabelText("Arrivée"));
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    expect(screen.getByRole("status")).toHaveTextContent("Touche la carte pour placer l'arrivée.");
    act(() => props().surClic?.(sossus));
    expect(props().arrivee).toEqual(sossus);
    expect(screen.getByRole("region", { name: "Itinéraire" })).toBeInTheDocument();
    fireEvent.focus(screen.getByLabelText("Départ"));
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    expect(screen.getByRole("status")).toHaveTextContent("le départ");
    act(() => props().surClic?.(ici));
    expect(props().depart).toEqual(ici);
    fireEvent.focus(screen.getByLabelText("Départ"));
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(props().surClic).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "Fermer la recherche" }));
    expect(screen.queryByRole("region", { name: "Itinéraire" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Point choisi/ }));
    expect(screen.getByRole("region", { name: "Itinéraire" })).toBeInTheDocument();
  });

  it("charge un trajet enregistré, le cadre, garde le suivi GPS et le retire des tracés gris", () => {
    const trajet = { id: 7, nom: "Dune 45", points: [ici, sossus], resume, etapes: [] };
    ecran({ trajet, traces: [{ id: 7, points: [ici, sossus] }, { id: 8, points: [sossus, ici] }] });
    expect(props()).toMatchObject({ itineraire: [ici, sossus], cadrer: [ici, sossus], suivre: true, depart: ici, arrivee: sossus });
    expect(props().traces?.map((t) => t.id)).toEqual([8]);
    expect(screen.getByRole("heading", { name: "Dune 45" })).toBeInTheDocument();
    expect(screen.getByText("Trajet enregistré")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enregistrer le trajet" })).toBeNull();
  });

  it("signale un trajet introuvable", () => {
    ecran({ trajetInconnu: true });
    expect(screen.getByText("Trajet introuvable : il a peut-être été supprimé.")).toBeInTheDocument();
  });
});

describe("EcranCarte : étapes", () => {
  it("ajoute une étape touchée sur la carte entre le départ et l'arrivée, la numérote et calcule par elle", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json({ ...reponse, troncons: [], manoeuvres: [] }));
    vi.stubGlobal("fetch", appel);
    ecran({ vers: sossus });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une étape" }));
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    expect(screen.getByRole("status")).toHaveTextContent("Touche la carte pour placer l'étape.");
    expect(screen.queryByRole("region", { name: "Itinéraire" })).toBeNull();
    act(() => props().surClic?.({ lat: -24.715, lon: 15.295 }));
    // Retour à la recherche : l'étape est listée et posée sur la carte, l'arrivée n'a pas bougé.
    expect(screen.getByRole("region", { name: "Itinéraire" })).toBeInTheDocument();
    expect(screen.getByText("Point choisi (-24.7150, 15.2950)")).toBeInTheDocument();
    expect(props().etapes).toMatchObject([{ lat: -24.715, lon: 15.295 }]);
    expect(props().arrivee).toEqual(sossus);
    fireEvent.click(screen.getByRole("button", { name: "Calculer l'itinéraire" }));
    await waitFor(() => expect(props().itineraire).toEqual([ici, sossus]));
    expect(new URL(String(appel.mock.calls[0][0]), "https://x").searchParams.get("etapes")).toBe("-24.715000,15.295000,Point%20choisi%20(-24.7150%2C%2015.2950)");
    expect(props().etapes).toHaveLength(1);
    // Effacer repart de zéro, étapes comprises.
    fireEvent.click(screen.getByRole("button", { name: "Effacer l'itinéraire" }));
    expect(props().etapes).toEqual([]);
  });

  it("dit pourquoi une étape est refusée (sur l'arrivée), et annule le choix sur la carte", () => {
    ecran({ vers: sossus });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une étape" }));
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    act(() => props().surClic?.(sossus));
    expect(screen.getByText("Trop près du départ ou de l'arrivée.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une étape" }));
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(props().surClic).toBeUndefined();
    expect(screen.getByRole("region", { name: "Itinéraire" })).toBeInTheDocument();
  });

  it("recharge un trajet enregistré avec ses étapes et propose tout de suite de démarrer", () => {
    const puits = etape(-24.715, 15.295, "Puits");
    ecran({ trajet: { id: 7, nom: "Dune 45", points: [ici, sossus], resume, etapes: [puits] } });
    expect(props().etapes).toEqual([puits]);
    // La feuille s'ouvre d'emblée (valeur non nulle dès l'ouverture).
    expect(props().ouvrirPanneau).toBe(0);
    expect(screen.getByRole("button", { name: "Démarrer la navigation" })).toBeInTheDocument();
  });
});

describe("EcranCarte : navigation", () => {
  const trajet = { id: 7, nom: "Dune 45", points: [ici, sossus], resume, etapes: [] as EtapePassage[] };

  function demarrer(t = trajet) {
    gps.etat = { position: ici, precisionM: 8, mesureeLe: new Date(horloge), erreur: null, enCours: false };
    const vue = ecran({ trajet: t });
    fireEvent.click(screen.getByRole("button", { name: "Démarrer la navigation" }));
    return vue;
  }

  it("démarre le guidage : bandeau, pied, carte qui suit et tourne, recherche masquée, puis quitte", () => {
    const { rerender } = demarrer();
    expect(props()).toMatchObject({ navigation: { cap: null }, masquerPanneau: true, decalageBas: "13rem", suivre: true });
    expect(screen.queryByRole("button", { name: /Où aller/ })).toBeNull();
    // Le relevé gardé d'avant le démarrage est périmé : on attend un relevé neuf, rien n'est inventé.
    expect(screen.getByText("Recherche du signal GPS…")).toBeInTheDocument();
    releve(ici);
    rerender(<EcranCarte lieux={[]} traces={[]} trajet={trajet} trajetInconnu={false} chercher={false} vers={null} />);
    expect(screen.getByRole("region", { name: "Navigation" })).toHaveTextContent("Vers Dune 45");
    expect(screen.getByRole("region", { name: "Trajet restant" })).toBeInTheDocument();
    expect(props().position).toEqual(ici);
    fireEvent.click(screen.getByRole("button", { name: "Quitter" }));
    expect(props()).toMatchObject({ navigation: null, masquerPanneau: false, suivre: true });
    expect(screen.queryByRole("region", { name: "Navigation" })).toBeNull();
    expect(screen.getByRole("button", { name: /Où aller/ })).toBeInTheDocument();
  });

  it("hors itinéraire, recalcule depuis la position réelle et suit la nouvelle route", async () => {
    const ecart = { lat: -24.7, lon: 15.32 };
    const appel = vi.fn().mockResolvedValue(Response.json({ ...reponse, itineraire: { ...reponse.itineraire, points: [ecart, sossus] } }));
    vi.stubGlobal("fetch", appel);
    const { rerender } = demarrer();
    releve(ecart);
    rerender(<EcranCarte lieux={[]} traces={[]} trajet={trajet} trajetInconnu={false} chercher={false} vers={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Recalculer depuis ici" }));
    await waitFor(() => expect(props().itineraire).toEqual([ecart, sossus]));
    expect(String(appel.mock.calls[0][0])).toBe("/api/geo/itineraire?de=-24.7%2C15.32&a=-24.73%2C15.29");
    // Un recalcul en route ne recadre pas la carte.
    expect(props().cadrer).toEqual([ici, sossus]);
  });

  it("bloque l'ajout d'une étape pendant un recalcul (aucune étape perdue)", async () => {
    const enAttente: { repondre?: (r: Response) => void } = {};
    vi.stubGlobal(
      "fetch",
      vi.fn().mockReturnValue(
        new Promise<Response>((r) => {
          enAttente.repondre = r;
        }),
      ),
    );
    const { rerender } = demarrer();
    releve({ lat: -24.7, lon: 15.32 });
    rerender(<EcranCarte lieux={[]} traces={[]} trajet={trajet} trajetInconnu={false} chercher={false} vers={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Recalculer depuis ici" }));
    expect(await screen.findByText("Nouvel itinéraire en calcul…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ajouter une étape" })).toBeDisabled();
    await act(async () => enAttente.repondre?.(Response.json(reponse)));
    expect(screen.getByRole("button", { name: "Ajouter une étape" })).toBeEnabled();
    // Après un recalcul en route, la route part du milieu du trajet : elle n'est plus proposée à l'enregistrement.
    fireEvent.click(screen.getByRole("button", { name: "Quitter" }));
    expect(screen.queryByRole("button", { name: "Enregistrer le trajet" })).toBeNull();
  });

  it("garde l'ancienne route et le dit quand le recalcul échoue", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("réseau")));
    const { rerender } = demarrer();
    releve({ lat: -24.7, lon: 15.32 });
    rerender(<EcranCarte lieux={[]} traces={[]} trajet={trajet} trajetInconnu={false} chercher={false} vers={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Recalculer depuis ici" }));
    expect(await screen.findByText("Pas de réseau : itinéraire impossible à calculer.")).toBeInTheDocument();
    expect(props().itineraire).toEqual([ici, sossus]);
  });

  it("ajoute une étape en route : recalcul depuis la position, par la nouvelle étape", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(reponse));
    vi.stubGlobal("fetch", appel);
    const { rerender } = demarrer();
    releve(ici);
    rerender(<EcranCarte lieux={[]} traces={[]} trajet={trajet} trajetInconnu={false} chercher={false} vers={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une étape" }));
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    // Le bandeau laisse la place à la consigne du choix.
    expect(screen.queryByRole("region", { name: "Navigation" })).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("placer l'étape");
    act(() => props().surClic?.({ lat: -24.715, lon: 15.295 }));
    await waitFor(() => expect(appel).toHaveBeenCalled());
    const url = new URL(String(appel.mock.calls[0][0]), "https://x");
    expect(url.searchParams.get("de")).toBe("-24.7,15.3");
    expect(url.searchParams.get("etapes")).toMatch(/^-24\.715000,15\.295000,/);
    await waitFor(() => expect(props().etapes).toHaveLength(1));
    expect(screen.getByRole("region", { name: "Navigation" })).toHaveTextContent(/Vers Point choisi/);
  });

  it("ajoute une étape en route depuis un lieu enregistré, ou dit pourquoi c'est refusé", async () => {
    const camp = { id: 1, nom: "Camp de base", type: "camp" as const, lat: sossus.lat, lon: sossus.lon };
    gps.etat = { position: ici, precisionM: 8, mesureeLe: new Date(horloge), erreur: null, enCours: false };
    ecran({ trajet, lieux: [camp] });
    fireEvent.click(screen.getByRole("button", { name: "Démarrer la navigation" }));
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une étape" }));
    fireEvent.click(screen.getByRole("button", { name: /Lieu enregistré/ }));
    expect(screen.getByRole("region", { name: "Ajouter une étape" })).toBeInTheDocument();
    fireEvent.focus(screen.getByLabelText("Étape"));
    fireEvent.click(screen.getByRole("button", { name: /Camp de base/ }));
    // Le camp est l'arrivée : refus expliqué, rien n'est demandé au serveur.
    expect(screen.getByText("Trop près du départ ou de l'arrivée.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Ajouter une étape" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une étape" }));
    fireEvent.click(screen.getByRole("button", { name: /Rechercher une adresse/ }));
    fireEvent.click(screen.getByRole("button", { name: "Revenir à la navigation" }));
    expect(screen.queryByRole("region", { name: "Ajouter une étape" })).toBeNull();
  });

  it("mode immersif : la boussole met la carte nord en haut puis la remet dans le sens de la marche", () => {
    demarrer();
    const boussole = () => screen.getByRole("button", { name: /^Boussole/ });
    expect(boussole()).toHaveAttribute("aria-pressed", "false");
    // Un glisser a coupé le suivi : toucher la boussole recentre aussi, carte nord en haut (cap 0).
    act(() => props().surSuivi?.(false));
    fireEvent.click(boussole());
    expect(props()).toMatchObject({ navigation: { cap: 0 }, suivre: true });
    expect(boussole()).toHaveAttribute("aria-pressed", "true");
    // Second toucher : retour au suivi du cap (inconnu ici : la caméra garde l'orientation).
    fireEvent.click(boussole());
    expect(props().navigation).toMatchObject({ cap: null });
    expect(boussole()).toHaveAttribute("aria-pressed", "false");
  });

  it("mode immersif : « Recentrer » apparaît quand la carte a été déplacée et relance le suivi", () => {
    demarrer();
    expect(screen.queryByRole("button", { name: "Recentrer" })).toBeNull();
    act(() => props().surSuivi?.(false));
    expect(props().suivre).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Recentrer" }));
    expect(props().suivre).toBe(true);
    expect(screen.queryByRole("button", { name: "Recentrer" })).toBeNull();
  });

  it("quitter le mode immersif remet la boussole au suivi du cap pour la prochaine navigation", () => {
    demarrer();
    fireEvent.click(screen.getByRole("button", { name: /^Boussole/ }));
    expect(props().navigation).toMatchObject({ cap: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Quitter" }));
    expect(props().navigation).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Démarrer la navigation" }));
    expect(props().navigation).toMatchObject({ cap: null });
  });

  it("annonce l'arrivée et termine la navigation", () => {
    const { rerender } = demarrer();
    releve(sossus);
    rerender(<EcranCarte lieux={[]} traces={[]} trajet={trajet} trajetInconnu={false} chercher={false} vers={null} />);
    expect(screen.getByRole("heading", { name: "Tu es arrivé" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Navigation" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Terminer" }));
    expect(props().navigation).toBeNull();
  });
});

describe("EcranCarte : étapes en route", () => {
  /** Point décalé de `est` et `nord` mètres de (45, 6) (données de test). */
  const decale = (est: number, nord: number) => ({ lat: 45 + nord / 111_195, lon: 6 + est / (111_195 * Math.cos((45 * Math.PI) / 180)) });
  /** 2 km tout droit vers l'est, trois étapes à 500, 1 000 et 1 500 m. */
  const droite = {
    id: 9,
    nom: "Lac du col",
    points: Array.from({ length: 21 }, (_, i) => decale(i * 100, 0)),
    resume,
    etapes: [etape(45, 6.0063, "Source"), etape(45, 6.0127, "Refuge"), etape(45, 6.019, "Gué")],
  };
  /** Boucle : retour au camp, l'arrivée à 8 m du départ ; l'étape « Lac » est au coin le plus éloigné. */
  const boucle = {
    id: 10,
    nom: "Retour au camp",
    points: [
      { lat: 45, lon: 6 },
      { lat: 45.009, lon: 6 },
      { lat: 45.009, lon: 6.013 },
      { lat: 45, lon: 6.013 },
      { lat: 45, lon: 6.0001 },
    ],
    resume,
    etapes: [etape(45.009, 6.013, "Lac")],
  };
  type Trajet = typeof droite;

  function demarrerSur(t: Trajet) {
    gps.etat = { position: t.points[0], precisionM: 8, mesureeLe: new Date(horloge), erreur: null, enCours: false };
    const vue = ecran({ trajet: t });
    fireEvent.click(screen.getByRole("button", { name: "Démarrer la navigation" }));
    const marcher = (position: { lat: number; lon: number }) => {
      releve(position);
      vue.rerender(<EcranCarte lieux={[]} traces={[]} trajet={t} trajetInconnu={false} chercher={false} vers={null} />);
    };
    return marcher;
  }
  const nomsEnvoyes = (appel: ReturnType<typeof vi.fn>, n = 0) =>
    lireEtapes(new URL(String(appel.mock.calls[n][0]), "https://x").searchParams.get("etapes"))?.map((e) => e.nom);

  it("ne renvoie au recalcul que les étapes pas encore passées, et n'affiche qu'elles en route, sans pastille A", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(reponse));
    vi.stubGlobal("fetch", appel);
    const marcher = demarrerSur(droite);
    // En route, la pastille du départ cacherait le point GPS : elle disparaît.
    expect(props().depart).toBeNull();
    marcher(decale(10, 0));
    expect(props().etapes?.map((e) => e.nom)).toEqual(["Source", "Refuge", "Gué"]);
    marcher(decale(500, 0));
    marcher(decale(700, 0));
    expect(props().etapes?.map((e) => e.nom)).toEqual(["Refuge", "Gué"]);
    // Sortie de la route après la 1re étape : le recalcul repart d'ici, par les deux étapes restantes.
    marcher(decale(720, 90));
    fireEvent.click(screen.getByRole("button", { name: "Recalculer depuis ici" }));
    await waitFor(() => expect(appel).toHaveBeenCalled());
    expect(nomsEnvoyes(appel)).toEqual(["Refuge", "Gué"]);
    await waitFor(() => expect(props().itineraire).toEqual([ici, sossus]));
  });

  it("notifie la sortie de l'itinéraire dans un bandeau au-dessus de la consigne, qu'un balayage ferme", () => {
    const marcher = demarrerSur(droite);
    marcher(decale(10, 0));
    marcher(decale(500, 0));
    expect(screen.queryByRole("region", { name: "Notification" })).toBeNull();
    marcher(decale(520, 90));
    const bandeau = screen.getByRole("region", { name: "Notification" });
    expect(bandeau).toHaveTextContent("Hors itinéraire");
    // Posé au-dessus de la consigne, dans le même cadre.
    const consigne = screen.getByRole("region", { name: "Navigation" });
    expect(bandeau.compareDocumentPosition(consigne) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.pointerDown(bandeau, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(bandeau, { pointerId: 1, clientX: 100, clientY: 30 });
    fireEvent.pointerUp(bandeau, { pointerId: 1, clientX: 100, clientY: 30 });
    expect(screen.queryByRole("region", { name: "Notification" })).toBeNull();
  });

  it("sur une boucle, sortir de la route près du départ ne fait perdre aucune étape au recalcul", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(reponse));
    vi.stubGlobal("fetch", appel);
    const marcher = demarrerSur(boucle);
    marcher({ lat: 45.0001, lon: 6 });
    // 55 m à côté de la route, tout près du départ… et de l'arrivée : la position projetée saute au bout de la boucle.
    marcher({ lat: 44.9995, lon: 6.0005 });
    expect(screen.getByRole("region", { name: "Navigation" })).toHaveTextContent(/Hors itinéraire/);
    expect(props().etapes?.map((e) => e.nom)).toEqual(["Lac"]);
    // La caméra cadre aussi le point où rejoindre la ligne.
    expect(props().navigation?.retour).toMatchObject({ lat: expect.any(Number), lon: expect.any(Number) });
    fireEvent.click(screen.getByRole("button", { name: "Recalculer depuis ici" }));
    await waitFor(() => expect(appel).toHaveBeenCalled());
    expect(nomsEnvoyes(appel)).toEqual(["Lac"]);
  });

  it("ajoute une étape en route : les restantes et la nouvelle, dans l'ordre de la route", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(reponse));
    vi.stubGlobal("fetch", appel);
    const marcher = demarrerSur(droite);
    marcher(decale(500, 0));
    marcher(decale(700, 0));
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une étape" }));
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    act(() => props().surClic?.(decale(1250, 30)));
    await waitFor(() => expect(appel).toHaveBeenCalled());
    expect(nomsEnvoyes(appel)).toEqual(["Refuge", expect.stringMatching(/^Point choisi/), "Gué"]);
    expect(new URL(String(appel.mock.calls[0][0]), "https://x").searchParams.get("de")).toBe(`${decale(700, 0).lat},${decale(700, 0).lon}`);
  });

  it("ignore la réponse d'un recalcul arrivée après « Quitter » et l'effacement de l'itinéraire", async () => {
    const enAttente: { repondre?: (r: Response) => void } = {};
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise<Response>((r) => (enAttente.repondre = r))));
    const marcher = demarrerSur(droite);
    marcher(decale(300, 80));
    fireEvent.click(screen.getByRole("button", { name: "Recalculer depuis ici" }));
    expect(await screen.findByText("Nouvel itinéraire en calcul…")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Quitter" }));
    fireEvent.click(screen.getByRole("button", { name: "Effacer l'itinéraire" }));
    expect(props().itineraire).toBeUndefined();
    await act(async () => enAttente.repondre?.(Response.json(reponse)));
    expect(props().itineraire).toBeUndefined();
    expect(screen.queryByRole("button", { name: "Démarrer la navigation" })).toBeNull();
  });

  it("ignore un calcul d'itinéraire arrivé après le démarrage de la navigation sur l'itinéraire affiché", async () => {
    const enAttente: { repondre?: (r: Response) => void } = {};
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise<Response>((r) => (enAttente.repondre = r))));
    gps.etat = { position: ici, precisionM: 8, mesureeLe: new Date(horloge), erreur: null, enCours: false };
    ecran({ trajet: droite, vers: sossus });
    fireEvent.click(screen.getByRole("button", { name: "Calculer l'itinéraire" }));
    fireEvent.click(screen.getByRole("button", { name: "Fermer la recherche" }));
    fireEvent.click(screen.getByRole("button", { name: "Démarrer la navigation" }));
    await act(async () => enAttente.repondre?.(Response.json(reponse)));
    expect(props().itineraire).toEqual(droite.points);
    expect(props()).toMatchObject({ suivre: true, navigation: { cap: null, retour: null } });
  });
});
