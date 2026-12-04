import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { lireContexteCockpit, type ContexteCockpit } from "@/lib/data/cockpit-contexte";
import { obtenirMeteo, type Meteo } from "@/lib/data/cockpit";
import { ContenuCockpit } from "./contenu";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/cockpit", () => ({ obtenirMeteo: vi.fn() }));
vi.mock("@/lib/data/cockpit-contexte", () => ({ lireContexteCockpit: vi.fn() }));
vi.mock("./bouton-position", () => ({ BoutonPosition: ({ libelle }: { libelle: string }) => <button type="button">{libelle}</button> }));

const maintenant = new Date().toISOString().slice(0, 16);
const heure = { heure: `${maintenant.slice(0, 11)}12:00`, temperature: 20, vent: 5, code: 0 };
const meteo: Meteo = {
  position: { lat: 1, lon: 2 },
  recu: new Date().toISOString(),
  enDirect: true,
  releve: {
    actuel: { ...heure, humidite: 30, ressentie: 19, rafales: 12, uv: 6, visibiliteM: 24000 },
    previsions: [heure],
    journee: { date: maintenant.slice(0, 10), lever: `${maintenant.slice(0, 11)}06:00`, coucher: `${maintenant.slice(0, 11)}19:35`, temperatureMax: 38, temperatureMin: 18, humiditeMin: 10, humiditeMax: 50, ventMax: 20 },
  },
};
const vide: ContexteCockpit = { robots: [], protocoles: [], constantes: undefined, trajet: null };

async function afficher(params: Record<string, string>) {
  render(await ContenuCockpit({ searchParams: Promise.resolve(params) }));
}
const boite = (nom: string) => within(screen.getByRole("region", { name: nom }));
const verdict = () => screen.getByRole("status", { name: /./ }).closest("[data-verdict]") as HTMLElement;

describe("contenu du cockpit", () => {
  beforeEach(() => {
    vi.mocked(lireContexteCockpit).mockReturnValue(vide);
    vi.mocked(obtenirMeteo).mockResolvedValue(meteo);
  });

  it("sans position, ne donne aucun verdict et affiche « Indisponible » plutôt qu'une valeur", async () => {
    await afficher({});
    expect(screen.getByRole("heading", { name: "Pas de verdict possible" })).toBeInTheDocument();
    expect(screen.getByText(/Position inconnue/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Me localiser" })).toBeInTheDocument();
    expect(boite("Conditions maintenant").getAllByText("Indisponible")).toHaveLength(6);
    expect(boite("Eau et chaleur").getAllByText("Indisponible").length).toBeGreaterThan(0);
    expect(boite("Alertes actives").getByText(/Alertes météo indisponibles\. Aucune alerte de robot\. Aucun protocole en retard\./)).toBeInTheDocument();
  });

  it("donne le feu vert en tête quand tout est calme et affiche les boîtes avec leur source", async () => {
    await afficher({ lat: "1", lon: "2" });
    expect(verdict()).toHaveAttribute("data-verdict", "partir");
    expect(screen.getByRole("heading", { name: "Tu peux partir" })).toBeInTheDocument();
    const conditions = boite("Conditions maintenant");
    expect(conditions.getByText("19")).toBeInTheDocument();
    expect(conditions.getByText("24")).toBeInTheDocument();
    expect(conditions.getByText(/Source : Open-Meteo, relevé de 12:00 \(heure locale du lieu\)/)).toBeInTheDocument();
    expect(boite("Prochaines heures").getByText("12:00 à 12:00")).toBeInTheDocument();
    expect(boite("Eau et chaleur").getByText("5")).toBeInTheDocument();
    expect(boite("Lever et coucher du soleil").getByText("06:00")).toBeInTheDocument();
    expect(boite("Lever et coucher du soleil").getByText("19:35")).toBeInTheDocument();
    expect(boite("Alertes actives").getByText(/Aucune alerte météo sur 12 h\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actualiser ma position" })).toBeInTheDocument();
  });

  it("laisse « Indisponible » aux mesures que la source ne donne pas", async () => {
    const ancien = { ...meteo, releve: { actuel: { ...meteo.releve.actuel, ressentie: undefined, rafales: null, uv: null, visibiliteM: null }, previsions: [heure] } };
    vi.mocked(obtenirMeteo).mockResolvedValue(ancien);
    await afficher({ lat: "1", lon: "2" });
    expect(boite("Conditions maintenant").getAllByText("Indisponible")).toHaveLength(4);
    expect(boite("Lever et coucher du soleil").getAllByText("Indisponible")).toHaveLength(2);
    expect(boite("Eau et chaleur").getAllByText("Indisponible").length).toBeGreaterThanOrEqual(2);
  });

  it("annonce l'abri et l'alerte météo quand un danger est en cours", async () => {
    const orage = { ...meteo, releve: { ...meteo.releve, actuel: { ...meteo.releve.actuel, code: 96 } } };
    vi.mocked(obtenirMeteo).mockResolvedValue(orage);
    await afficher({ lat: "1", lon: "2" });
    expect(screen.getByRole("heading", { name: "Abrite-toi maintenant" }).closest("[role=alert]")).toBeInTheDocument();
    expect(boite("Alertes actives").getByText("Orage annoncé (à partir de 12:00).")).toBeInTheDocument();
  });

  it("signale une donnée ancienne, la source de secours et la chaleur annoncée", async () => {
    vi.mocked(obtenirMeteo).mockResolvedValue({ ...meteo, enDirect: false, releve: { ...meteo.releve, actuel: { ...meteo.releve.actuel, temperature: 45 } } });
    await afficher({ lat: "1", lon: "2" });
    expect(screen.getByRole("alert", { name: "" })).toHaveTextContent("dernière donnée reçue");
    expect(boite("Alertes actives").getByText(/Chaleur de 40/)).toBeInTheDocument();
    expect(boite("Alertes actives").getByText(/Météo de secours, reçue le/)).toBeInTheDocument();
    expect(boite("Conditions maintenant").getByText(/Source : météo de secours/)).toBeInTheDocument();
  });

  it("prévient quand le relevé de secours vient d'un autre lieu et n'en tire aucun chiffre", async () => {
    vi.mocked(obtenirMeteo).mockResolvedValue({ ...meteo, enDirect: false });
    await afficher({ lat: "5", lon: "2" });
    expect(screen.getByText(/ne décrivent pas ta position : le relevé a été pris à 445 km/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pas de verdict possible" })).toBeInTheDocument();
    expect(boite("Conditions maintenant").getAllByText("Indisponible")).toHaveLength(6);
  });

  it("ne parle pas d'autre lieu pour un relevé pris tout près", async () => {
    vi.mocked(obtenirMeteo).mockResolvedValue({ ...meteo, enDirect: false });
    await afficher({ lat: "1.001", lon: "2" });
    expect(screen.queryByText(/ne décrivent pas ta position/)).not.toBeInTheDocument();
  });

  it("dit quand aucune donnée n'existe", async () => {
    vi.mocked(obtenirMeteo).mockResolvedValue(null);
    await afficher({ lat: "1", lon: "2" });
    expect(screen.getByText(/Météo injoignable et aucune donnée déjà reçue/)).toBeInTheDocument();
    expect(boite("Conditions maintenant").getByText("Source : Open-Meteo, aucune donnée reçue.")).toBeInTheDocument();
  });

  it("n'annonce pas 12 h de calme avec une donnée ancienne", async () => {
    vi.mocked(obtenirMeteo).mockResolvedValue({ ...meteo, enDirect: false });
    await afficher({ lat: "1", lon: "2" });
    expect(screen.getByText(/Aucune alerte sur les 1 h de prévision encore valables\./)).toBeInTheDocument();
    expect(screen.queryByText(/Aucune alerte météo sur 12 h/)).not.toBeInTheDocument();
  });

  it("signale une prévision périmée", async () => {
    vi.mocked(obtenirMeteo).mockResolvedValue({ ...meteo, enDirect: false, releve: { ...meteo.releve, actuelPerime: true, previsions: [] } });
    await afficher({ lat: "1", lon: "2" });
    expect(screen.getByText(/Prévision périmée : aucun danger à venir ne peut être exclu/)).toBeInTheDocument();
    expect(boite("Alertes actives").getByText(/aucun danger ne peut être exclu/)).toBeInTheDocument();
    expect(boite("Conditions maintenant").getByText(/Mesure ancienne/)).toBeInTheDocument();
    expect(boite("Prochaines heures").getAllByText("Indisponible")).toHaveLength(2);
  });

  it("liste les alertes des robots et des protocoles avec leur source et leur heure, même sans position", async () => {
    vi.mocked(lireContexteCockpit).mockReturnValue({
      ...vide,
      robots: [{ id: 1, robot: "CH2019", signale: "2026-12-04T06:00:00Z", titre: "CH2019 : serpent, zone nord", gravite: "haute", rouge: true, ancienne: false }],
      protocoles: [{ id: 2, nom: "Filtre à eau", periodiciteJours: 1, creeLe: "2026-11-01T08:00:00Z", derniereExecution: "2026-11-30T08:00:00Z", dernierConforme: true }],
    });
    await afficher({});
    const alertes = boite("Alertes actives");
    expect(alertes.getByText("CH2019 : serpent, zone nord")).toBeInTheDocument();
    expect(alertes.getByText("Robot CH2019, signalée le 2026-12-04 06:00 UTC")).toBeInTheDocument();
    expect(alertes.getByText("Filtre à eau")).toBeInTheDocument();
    expect(alertes.getByText(/Protocoles, échéance le 2026-12-01/)).toBeInTheDocument();
  });

  it("affiche l'eau bue et le risque quand des constantes récentes existent", async () => {
    vi.mocked(lireContexteCockpit).mockReturnValue({
      ...vide,
      constantes: { id: 1, saisie: new Date().toISOString(), frequenceCardiaque: 70, eauLitres: 1.5, symptomes: [], sourcePouls: "saisie" },
    });
    await afficher({ lat: "1", lon: "2" });
    const eau = boite("Eau et chaleur");
    expect(eau.getByText("1,5")).toBeInTheDocument();
    expect(eau.getByText(/Risque de coup de chaleur/)).toBeInTheDocument();
    expect(eau.getByRole("link", { name: "Saisir mes constantes" })).toHaveAttribute("href", "/sante");
  });

  it("donne l'accès direct au GPS du prochain trajet", async () => {
    vi.mocked(lireContexteCockpit).mockReturnValue({ ...vide, trajet: { id: 9, nom: "Camp base, Namib", creeLe: "2026-12-03T10:00:00Z", distanceM: 12400, dureeH: 3.5 } });
    await afficher({ lat: "1", lon: "2" });
    const trajet = boite("Prochain trajet");
    expect(trajet.getByRole("link", { name: /Lancer le GPS/ })).toHaveAttribute("href", "/carte?trajet=9");
    expect(trajet.getByText("12,4 km")).toBeInTheDocument();
    expect(trajet.getByText("3 h 30")).toBeInTheDocument();
  });

  it("propose de préparer un trajet quand aucun n'est enregistré", async () => {
    await afficher({ lat: "1", lon: "2" });
    expect(boite("Prochain trajet").getByRole("link", { name: "Préparer un trajet" })).toHaveAttribute("href", "/carte?chercher=1");
  });

  it("garde la saisie de la position à la main", async () => {
    await afficher({});
    expect(screen.getByLabelText("Latitude")).toBeInTheDocument();
    expect(screen.getByLabelText("Longitude")).toBeInTheDocument();
  });
});
