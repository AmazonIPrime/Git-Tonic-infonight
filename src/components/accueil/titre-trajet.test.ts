import { describe, expect, it } from "vitest";
import { nomCourt, nomCourtEtape, nomParDefaut, titreTrajet, villeDe } from "./titre-trajet";

const LE = new Date("2026-12-04T10:00:00Z");

describe("nom court d'un lieu", () => {
  it.each([
    ["12 Sam Nujoma Avenue, Walvis Bay", "Sam Nujoma Avenue"],
    ["4b Rue de la Paix", "Rue de la Paix"],
    ["12 bis rue Lepic, Paris", "rue Lepic"],
    ["32 34 Rue de Fontarabie", "Rue de Fontarabie"],
    ["Point choisi (-24.7270, 15.3410)", "Point choisi"],
    ["  Sossusvlei, Hardap  ", "Sossusvlei"],
    ["1240", "1240"],
  ])("%s → %s", (nom, attendu) => expect(nomCourt(nom)).toBe(attendu));
});

describe("ville d'une précision Photon", () => {
  it.each([
    ["75001 Paris, Île-de-France, France", "Paris"],
    ["SW1A 1AA London, England", "London"],
    ["Walvis Bay, Erongo", "Walvis Bay"],
    ["9000", ""],
  ])("%s → %s", (detail, attendu) => expect(villeDe(detail)).toBe(attendu));
});

describe("nom court d'une étape", () => {
  it("rien pour la position GPS ou un point touché sur la carte", () => {
    expect(nomCourtEtape({ nom: "Ma position", genre: "position" })).toBeNull();
    expect(nomCourtEtape({ nom: "Point choisi (-24.7, 15.3)", genre: "carte" })).toBeNull();
  });

  it("le nom d'un lieu enregistré ou d'un lieu Photon ; la ville pour une adresse de rue", () => {
    expect(nomCourtEtape({ nom: "Camp de base", genre: "lieu" })).toBe("Camp de base");
    expect(nomCourtEtape({ nom: "Sossusvlei", genre: "adresse", detail: "Hardap, Namibie" })).toBe("Sossusvlei");
    expect(nomCourtEtape({ nom: "12 Sam Nujoma Avenue", genre: "adresse", detail: "9000 Walvis Bay, Erongo" })).toBe("Walvis Bay");
    // Adresse de rue sans ville connue : la rue, sans son numéro.
    expect(nomCourtEtape({ nom: "12 Sam Nujoma Avenue", genre: "adresse" })).toBe("Sam Nujoma Avenue");
  });
});

describe("nom proposé à l'enregistrement", () => {
  const sossus = { nom: "Sossusvlei", genre: "adresse" as const, detail: "Hardap" };
  it("« Départ → Arrivée » quand les deux ont un nom", () => {
    expect(nomParDefaut({ nom: "Camp", genre: "lieu" }, sossus, LE)).toBe("Camp → Sossusvlei");
  });
  it("« Vers Arrivée » depuis la position GPS", () => {
    expect(nomParDefaut({ nom: "Ma position", genre: "position" }, sossus, LE)).toBe("Vers Sossusvlei");
  });
  it("« Trajet du <date> » sans aucun nom de lieu", () => {
    expect(nomParDefaut({ nom: "Ma position", genre: "position" }, { nom: "Point choisi (1, 2)", genre: "carte" }, LE)).toBe("Trajet du 4 décembre");
  });
  it("reste sous la longueur acceptée par le serveur", () => {
    expect(nomParDefaut({ nom: "x".repeat(60), genre: "lieu" }, { nom: "y".repeat(60), genre: "lieu" }, LE)).toHaveLength(80);
  });
});

describe("titre d'une carte de l'historique", () => {
  it("raccourcit un ancien nom « De … à … » long, le nom complet en sous-titre", () => {
    const nom = "De Ma position à Sossusvlei, Hardap, Namibie";
    expect(titreTrajet(nom)).toEqual({ titre: "Ma position → Sossusvlei", detail: nom });
  });
  it("raccourcit un « De … à … » court s'il commence par un numéro de rue", () => {
    expect(titreTrajet("De 3 Rue A à B")).toEqual({ titre: "Rue A → B", detail: "De 3 Rue A à B" });
    expect(titreTrajet("De A à 3 Rue B")).toEqual({ titre: "A → Rue B", detail: "De A à 3 Rue B" });
  });
  it("raccourcit une adresse brute", () => {
    expect(titreTrajet("12 Sam Nujoma Avenue, 9000 Walvis Bay")).toEqual({ titre: "Sam Nujoma Avenue", detail: "12 Sam Nujoma Avenue, 9000 Walvis Bay" });
  });
  it("garde tel quel un nom choisi à la main", () => {
    expect(titreTrajet("De Camp à Dune 45")).toEqual({ titre: "De Camp à Dune 45", detail: null });
    expect(titreTrajet("Vers la dune 45")).toEqual({ titre: "Vers la dune 45", detail: null });
    expect(titreTrajet("Dernier tour à pied le long de la rivière asséchée")).toEqual({ titre: "Dernier tour à pied le long de la rivière asséchée", detail: null });
  });
});
