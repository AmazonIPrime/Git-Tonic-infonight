import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DELAI_REPONSE_MIN,
  MOTIF_VIBRATION_ALERTE,
  RAPPEL_RELANCE_MS,
  RELANCE_INACTIVITE_MIN,
  formaterHorodatage,
} from "@/lib/domain/qg";
import { signalerBienEtre, signalerRelanceSansReponse } from "./actions";
import { bipSiPret } from "./audio";
import { ajouterContactUrgence } from "./contacts-urgence";
import { CLE_CONTACTS_ACTIFS } from "./gestion-contacts-urgence";
import { CLE_SURVEILLANCE, Surveillance } from "./surveillance";

const etatChemin = vi.hoisted(() => ({ chemin: "/qg" }));
vi.mock("next/navigation", () => ({ usePathname: () => etatChemin.chemin }));
vi.mock("./actions", () => ({ signalerBienEtre: vi.fn(), signalerRelanceSansReponse: vi.fn() }));
vi.mock("./audio", async (original) => ({ ...(await original<typeof import("./audio")>()), bipSiPret: vi.fn() }));

const MINUTE = 60_000;
/** Heure HH:MM du téléphone qui fait tourner les tests, pour une heure UTC du 03/12. */
const ici = (hhmm: string) => formaterHorodatage(`2026-12-03T${hhmm}:00.000Z`, { jour: false });
const avant = (hhmm: string) => `Sans réponse avant ${ici(hhmm)}, le QG sera alerté.`;
const vibrate = vi.fn();
let visibilite: DocumentVisibilityState = "visible";

async function patienter(ms: number) {
  await act(async () => vi.advanceTimersByTime(ms));
}

async function cliquer(nom: string) {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: nom })));
}

async function activer() {
  render(<Surveillance />);
  await cliquer("Activer la surveillance active");
}

function relance() {
  return screen.queryByRole("alertdialog", { name: "Tout va bien ?" });
}

async function toucher() {
  await act(async () => fireEvent.pointerDown(document.body));
}

async function bouger(x: number) {
  await act(async () => {
    globalThis.dispatchEvent(Object.assign(new Event("devicemotion"), { acceleration: { x, y: 0, z: 0 } }));
  });
}

async function changerVisibilite(etat: DocumentVisibilityState) {
  visibilite = etat;
  await act(async () => document.dispatchEvent(new Event("visibilitychange")));
}

/** Écran verrouillé : les minuteurs ne tournent plus, seule l'horloge avance ; puis retour sur l'appli. */
async function veillePuisRetour(ms: number) {
  visibilite = "hidden";
  vi.setSystemTime(Date.now() + ms);
  await changerVisibilite("visible");
}

describe("surveillance active sur le téléphone de l'explorateur", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T22:00:00Z"));
    visibilite = "visible";
    etatChemin.chemin = "/qg";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibilite);
    vi.stubGlobal("navigator", { vibrate });
    vi.mocked(signalerBienEtre).mockResolvedValue(undefined);
    vi.mocked(signalerRelanceSansReponse).mockResolvedValue(undefined);
  });
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("s'active d'un gros bouton et s'en souvient", async () => {
    await activer();
    expect(localStorage.getItem(CLE_SURVEILLANCE)).toBe("oui");
    expect(screen.getByRole("status")).toHaveTextContent("Surveillance en marche.");
    expect(screen.getByText(/seule la vibration te relancera/)).toBeInTheDocument();
    expect(screen.getByText(/ne sait pas garder l'écran allumé/)).toBeInTheDocument();
    expect(screen.getByText("La surveillance te suit sur toutes les pages de l'appli, même hors du QG.")).toBeInTheDocument();
  });

  it("prévient, avant activation, qu'elle ne marche que page ouverte", () => {
    render(<Surveillance />);
    expect(screen.getByText("La surveillance te suit sur toutes les pages de l'appli, même hors du QG.")).toBeInTheDocument();
  });

  it("demande « Tout va bien ? » en plein écran après l'inactivité, et vibre et bipe toutes les 10 s", async () => {
    await activer();
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE - RAPPEL_RELANCE_MS);
    expect(relance()).toBeNull();
    expect(vibrate).not.toHaveBeenCalled();
    await patienter(RAPPEL_RELANCE_MS);
    expect(relance()).toHaveAccessibleDescription(avant("22:25"));
    expect(screen.getByText(`Aucun mouvement ni toucher depuis ${ici("22:00")}.`)).toBeInTheDocument();
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(MOTIF_VIBRATION_ALERTE);
    expect(bipSiPret).toHaveBeenCalledOnce();
    await patienter(RAPPEL_RELANCE_MS * 2);
    expect(vibrate).toHaveBeenCalledTimes(3);
    expect(bipSiPret).toHaveBeenCalledTimes(3);
  });

  it("repart de zéro à chaque toucher ou mouvement net, pas à un tremblement", async () => {
    await activer();
    await patienter((RELANCE_INACTIVITE_MIN - 1) * MINUTE);
    await toucher();
    await patienter((RELANCE_INACTIVITE_MIN - 1) * MINUTE);
    await bouger(4);
    await patienter((RELANCE_INACTIVITE_MIN - 1) * MINUTE);
    expect(relance()).toBeNull();
    await bouger(0.2);
    await patienter(MINUTE);
    expect(relance()).not.toBeNull();
  });

  it("une fois affichée, ne cède qu'au bouton, et l'affiche sans attendre le prochain tour", async () => {
    await activer();
    vi.setSystemTime(Date.now() + RELANCE_INACTIVITE_MIN * MINUTE);
    await bouger(4);
    expect(relance()).not.toBeNull();
    await toucher();
    await bouger(4);
    await patienter(MINUTE);
    expect(relance()).not.toBeNull();
    expect(screen.getByRole("button", { name: "Oui, je vais bien" })).toBeInTheDocument();
  });

  it("envoie un vrai check-in à la réponse et arrête la relance", async () => {
    await activer();
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE);
    await cliquer("Oui, je vais bien");
    expect(signalerBienEtre).toHaveBeenCalledOnce();
    expect(relance()).toBeNull();
    expect(vibrate).toHaveBeenLastCalledWith(0);
    expect(screen.getByText(`Réponse reçue par le QG à ${ici("22:20")}.`)).toBeInTheDocument();
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE - RAPPEL_RELANCE_MS);
    expect(relance()).toBeNull();
    expect(signalerRelanceSansReponse).not.toHaveBeenCalled();
  });

  it("dit quand la réponse n'a pas pu partir", async () => {
    vi.mocked(signalerBienEtre).mockRejectedValueOnce(new Error("hors ligne"));
    await activer();
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE);
    await cliquer("Oui, je vais bien");
    expect(screen.getByText(/Réponse non transmise au QG/)).toBeInTheDocument();
  });

  it("prévient le QG une seule fois sans réponse, puis de nouveau à la relance suivante", async () => {
    await activer();
    await patienter((RELANCE_INACTIVITE_MIN + DELAI_REPONSE_MIN) * MINUTE - RAPPEL_RELANCE_MS);
    expect(signalerRelanceSansReponse).not.toHaveBeenCalled();
    await patienter(RAPPEL_RELANCE_MS);
    expect(signalerRelanceSansReponse).toHaveBeenCalledOnce();
    expect(relance()).toHaveAccessibleDescription("Pas de réponse : le QG est alerté. Touche le bouton pour le rassurer.");
    await patienter(MINUTE);
    expect(signalerRelanceSansReponse).toHaveBeenCalledOnce();
    await cliquer("Oui, je vais bien");
    await patienter((RELANCE_INACTIVITE_MIN + DELAI_REPONSE_MIN) * MINUTE);
    expect(signalerRelanceSansReponse).toHaveBeenCalledTimes(2);
  });

  it("réessaie de prévenir le QG quand le réseau manque", async () => {
    vi.mocked(signalerRelanceSansReponse).mockRejectedValueOnce(new Error("hors ligne"));
    await activer();
    await patienter((RELANCE_INACTIVITE_MIN + DELAI_REPONSE_MIN) * MINUTE);
    expect(relance()).toHaveAccessibleDescription("QG pas encore prévenu (pas de réseau) : nouvel essai dans 10 s.");
    await patienter(RAPPEL_RELANCE_MS);
    expect(signalerRelanceSansReponse).toHaveBeenCalledTimes(2);
    expect(relance()).toHaveAccessibleDescription(/le QG est alerté/);
  });

  it("n'envoie pas deux fois pendant qu'un envoi est en cours, et ne clôt pas une relance déjà répondue", async () => {
    let terminer: () => void = () => undefined;
    vi.mocked(signalerRelanceSansReponse).mockImplementationOnce(() => new Promise<void>((ok) => (terminer = ok)));
    await activer();
    await patienter((RELANCE_INACTIVITE_MIN + DELAI_REPONSE_MIN) * MINUTE);
    expect(relance()).toHaveAccessibleDescription("Pas de réponse : alerte en cours d'envoi au QG…");
    await patienter(RAPPEL_RELANCE_MS);
    expect(signalerRelanceSansReponse).toHaveBeenCalledOnce();
    await cliquer("Oui, je vais bien");
    await act(async () => terminer());
    await patienter((RELANCE_INACTIVITE_MIN + DELAI_REPONSE_MIN) * MINUTE);
    expect(signalerRelanceSansReponse).toHaveBeenCalledTimes(2);
  });

  it("au déverrouillage après plus de 25 min, affiche la relance et relance le délai au lieu d'alerter le QG", async () => {
    await activer();
    await veillePuisRetour((RELANCE_INACTIVITE_MIN + DELAI_REPONSE_MIN + 5) * MINUTE);
    expect(relance()).toHaveAccessibleDescription(avant("22:35"));
    expect(signalerRelanceSansReponse).not.toHaveBeenCalled();
    await patienter(DELAI_REPONSE_MIN * MINUTE - RAPPEL_RELANCE_MS);
    expect(signalerRelanceSansReponse).not.toHaveBeenCalled();
    await patienter(RAPPEL_RELANCE_MS);
    expect(signalerRelanceSansReponse).toHaveBeenCalledOnce();
  });

  it("refait courir le délai de réponse à chaque retour, même pour une relance déjà vue", async () => {
    await activer();
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE);
    expect(relance()).toHaveAccessibleDescription(avant("22:25"));
    await veillePuisRetour(10 * MINUTE);
    expect(relance()).toHaveAccessibleDescription(avant("22:35"));
    expect(signalerRelanceSansReponse).not.toHaveBeenCalled();
  });

  it("ne prévient jamais le QG tant que la page est cachée (autre onglet), même si les minuteurs tournent", async () => {
    await activer();
    await changerVisibilite("hidden");
    await patienter(3 * 60 * MINUTE);
    expect(signalerRelanceSansReponse).not.toHaveBeenCalled();
    expect(relance()).toHaveAccessibleDescription("Réponds dès que tu vois ce message.");
    await changerVisibilite("visible");
    expect(relance()).toHaveAccessibleDescription(avant("01:05"));
    expect(signalerRelanceSansReponse).not.toHaveBeenCalled();
  });

  it("ne prévient pas le QG si la page se cache pendant la relance vue", async () => {
    await activer();
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE);
    await changerVisibilite("hidden");
    await patienter(DELAI_REPONSE_MIN * MINUTE * 3);
    expect(signalerRelanceSansReponse).not.toHaveBeenCalled();
  });

  it("reprend toute seule après un rechargement, et s'arrête sur demande", async () => {
    localStorage.setItem(CLE_SURVEILLANCE, "oui");
    render(<Surveillance />);
    expect(screen.getByRole("status")).toHaveTextContent("Surveillance en marche.");
    await cliquer("Arrêter la surveillance");
    expect(localStorage.getItem(CLE_SURVEILLANCE)).toBeNull();
    await patienter((RELANCE_INACTIVITE_MIN + DELAI_REPONSE_MIN) * MINUTE);
    expect(relance()).toBeNull();
    expect(screen.getByRole("button", { name: "Activer la surveillance active" })).toBeInTheDocument();
  });

  it("demande en grand un toucher pour réarmer son et vibration après un rechargement", async () => {
    vi.stubGlobal(
      "AudioContext",
      class {
        state = "suspended";
        resume = vi.fn(async () => undefined);
        close = vi.fn(async () => undefined);
      },
    );
    localStorage.setItem(CLE_SURVEILLANCE, "oui");
    render(<Surveillance />);
    expect(screen.getByRole("alert")).toHaveTextContent("Touche l'écran pour réarmer le son et la vibration de la surveillance");
    expect(screen.queryByText(/seule la vibration/)).not.toBeInTheDocument();
  });

  it("hors de /qg, inactive, n'affiche rien", () => {
    etatChemin.chemin = "/cockpit";
    render(<Surveillance />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("region", { name: "Surveillance active" })).toBeNull();
  });

  it("hors de /qg, la relance plein écran survit et s'y répond", async () => {
    etatChemin.chemin = "/cockpit";
    localStorage.setItem(CLE_SURVEILLANCE, "oui");
    render(<Surveillance />);
    expect(screen.queryByRole("status")).toBeNull();
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE);
    expect(relance()).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Arrêter la surveillance" })).toBeNull();
    await cliquer("Oui, je vais bien");
    expect(signalerBienEtre).toHaveBeenCalledOnce();
    expect(relance()).toBeNull();
  });

  it("propose un SMS tout prêt aux contacts d'urgence sur l'écran d'alerte", async () => {
    ajouterContactUrgence("Sarah", "+267 12 345 678");
    localStorage.setItem(CLE_CONTACTS_ACTIFS, "oui");
    await activer();
    expect(screen.queryByRole("link", { name: "SMS à Sarah" })).toBeNull();
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE);
    const lien = screen.getByRole("link", { name: "SMS à Sarah" });
    expect(lien.getAttribute("href")).toContain("sms:+26712345678?body=");
    expect(lien.getAttribute("href")).toContain(encodeURIComponent("Si tu reçois ce message, préviens les secours."));
    await cliquer("Oui, je vais bien");
    expect(screen.queryByRole("link", { name: "SMS à Sarah" })).toBeNull();
  });

  it("sans l'option activée, aucun SMS d'urgence n'est proposé", async () => {
    ajouterContactUrgence("Sarah", "+267 12 345 678");
    await activer();
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE);
    expect(screen.queryByRole("link", { name: "SMS à Sarah" })).toBeNull();
  });

  it("joint la position du téléphone au SMS d'urgence quand elle est disponible", async () => {
    vi.stubGlobal("navigator", {
      vibrate,
      geolocation: {
        getCurrentPosition: (reussite: (position: { coords: { latitude: number; longitude: number } }) => void) =>
          reussite({ coords: { latitude: -22.56789, longitude: 17.1234 } }),
      },
    });
    ajouterContactUrgence("Sarah", "+267 12 345 678");
    localStorage.setItem(CLE_CONTACTS_ACTIFS, "oui");
    localStorage.setItem(CLE_SURVEILLANCE, "oui");
    etatChemin.chemin = "/cockpit";
    render(<Surveillance />);
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE);
    const lien = screen.getByRole("link", { name: "SMS à Sarah" });
    expect(lien.getAttribute("href")).toContain(encodeURIComponent("Ma position : -22.5679, 17.1234."));
    await cliquer("Oui, je vais bien");
  });
});

